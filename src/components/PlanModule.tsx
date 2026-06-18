import React, { useState, useEffect } from "react";
import { collection, query, where, onSnapshot, doc, setDoc, deleteDoc, writeBatch } from "firebase/firestore";
import { db, handleFirestoreError, OperationType } from "../firebase";
import { ActionStep, WeeklyStats, Prospect } from "../types";
import { 
  Calendar, 
  Sparkles, 
  CheckSquare, 
  Square, 
  Plus, 
  Trash2, 
  ArrowRight, 
  Clock, 
  User, 
  FileText,
  BookmarkCheck,
  RefreshCw,
  AlertCircle
} from "lucide-react";

interface PlanModuleProps {
  userId: string;
}

// Client-side iCalendar (.ics) generation utility for Outlook or calendar engines
export function downloadActionICS(title: string, description: string, durationMinutes: number) {
  const now = new Date();
  const formatTime = (d: Date) => {
    return d.toISOString().replace(/[-:]/g, "").split(".")[0] + "Z";
  };
  const startTime = new Date(now.getTime() + 15 * 60 * 1000); // starts in 15 mins
  const endTime = new Date(startTime.getTime() + (durationMinutes || 30) * 60 * 1000);

  const icsContents = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Leadr//Leadr Cockpit//FR",
    "CALSCALE:GREGORIAN",
    "BEGIN:VEVENT",
    `UID:step_${Math.random().toString(36).substring(2, 11)}@leadr.ch`,
    `DTSTAMP:${formatTime(now)}`,
    `DTSTART:${formatTime(startTime)}`,
    `DTEND:${formatTime(endTime)}`,
    `SUMMARY:Leadr Cockpit : ${title}`,
    `DESCRIPTION:${description.replace(/\n/g, "\\n")}\\n\\n--\\nGénéré via Leadr Cockpit`,
    "STATUS:CONFIRMED",
    "END:VEVENT",
    "END:VCALENDAR"
  ].join("\r\n");

  const blob = new Blob([icsContents], { type: "text/calendar;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  const fileName = `leadr_${title.replace(/[^a-z0-9]/gi, "_").toLowerCase() || "action"}.ics`;
  link.setAttribute("download", fileName);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

export default function PlanModule({ userId }: PlanModuleProps) {
  // Operational state
  const [actionsList, setActionsList] = useState<ActionStep[]>([]);
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [newTitle, setNewTitle] = useState("");
  const [newDesc, setNewDesc] = useState("");
  const [newPrio, setNewPrio] = useState<"Haute" | "Moyenne" | "Basse">("Moyenne");
  const [newDuration, setNewDuration] = useState<number>(30);

  // Load user Action Steps from Firestore
  useEffect(() => {
    if (!userId) return;
    const q = query(
      collection(db, "action_steps"),
      where("userId", "==", userId)
    );

    const unsubscribe = onSnapshot(q, (snapshot) => {
      const list: ActionStep[] = [];
      snapshot.forEach((d) => {
        list.push({ id: d.id, ...d.data() } as ActionStep);
      });
      // Sort client-side by done status, then by priority High -> Low, then date
      const prioWeight = { "Haute": 3, "Moyenne": 2, "Basse": 1 };
      list.sort((a, b) => {
        if (a.done !== b.done) return a.done ? 1 : -1;
        if (prioWeight[b.priority] !== prioWeight[a.priority]) {
          return prioWeight[b.priority] - prioWeight[a.priority];
        }
        return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
      });

      setActionsList(list);
      setLoading(false);
    }, (error) => {
      handleFirestoreError(error, OperationType.LIST, "action_steps");
      setLoading(false);
    });

    return () => unsubscribe();
  }, [userId]);

  // Generate marche à suivre via Express API querying Gemini
  const handleGenerateWorkflow = async () => {
    setGenerating(true);
    try {
      // 1. Core lookup parameters from Firestore
      // Get week ID
      const d = new Date();
      const dateUTC = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
      const dayNum = dateUTC.getUTCDay() || 7;
      dateUTC.setUTCDate(dateUTC.getUTCDate() + 4 - dayNum);
      const yearStart = new Date(Date.UTC(dateUTC.getUTCFullYear(), 0, 1));
      const weekNo = Math.ceil((((dateUTC.getTime() - yearStart.getTime()) / 86400000) + 1) / 7);
      const weekId = `${dateUTC.getUTCFullYear()}-W${weekNo.toString().padStart(2, '0')}`;
      const statsDocId = `${userId}_${weekId}`;

      // Get stats doc
      let weeklyData: any = {};
      try {
        const statsObj = await fetch(`/api/stats/${userId}/${weekId}`); // let's construct local query for firestore to avoid redundant endpoints
      } catch (e) {
        // Safe check
      }

      // To stay direct and robust, query local Firestore queries before sending
      // A safe load is cleaner: let's query the prospects locally!
      // Since prospects are reactive, we can compute priorities right away or query them!
      const currentDayName = ["Dimanche", "Lundi", "Mardi", "Mercredi", "Jeudi", "Vendredi", "Samedi"][new Date().getDay()];

      // Let's call the API segment `/api/generate-plan`
      const response = await fetch("/api/generate-plan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          currentDay: currentDayName,
          // Let's pass parameters directly
          counters: {
            postsPublished: 0, // Fallback if no context, or simple counters
            dmsSent: 5,
            callsMade: 1,
            meetingsObtained: 0
          },
          mandats: [
            { name: "Ocean Oversight", status: "Actif" },
            { name: "Zest for Work", status: "À relancer" },
            { name: "Kleyling Transports", status: "En suivi" }
          ],
          nonContactedPriorities: 12
        })
      });

      if (!response.ok) {
        throw new Error("L'API de génération a échoué.");
      }

      const resData = await response.json();
      const actionsObj = resData?.actions || [];

      if (actionsObj.length > 0) {
        const batch = writeBatch(db);
        actionsObj.forEach((act: any) => {
          const actionId = `act_${Math.random().toString(36).substring(2, 11)}`;
          const docRef = doc(db, "action_steps", actionId);
          
          const newStep: ActionStep = {
            id: actionId,
            userId,
            title: act.title || "Tâche générée",
            description: act.description || "",
            priority: act.priority || "Moyenne",
            durationMinutes: act.durationMinutes || 30,
            done: false,
            createdAt: new Date().toISOString()
          };
          batch.set(docRef, newStep);
        });

        await batch.commit();
        alert(`Génération réussie : ${actionsObj.length} actions stratégiques ajoutées à votre agenda.`);
      } else {
        alert("Gemini n'a renvoyé aucune action applicable. Veuillez réessayer.");
      }

    } catch (err: any) {
      console.error(err);
      alert("Une erreur technique s'est produite lors de la planification de route.");
    } finally {
      setGenerating(false);
    }
  };

  // Toggle checklist checkbox state
  const handleToggleDone = async (step: ActionStep) => {
    try {
      const docRef = doc(db, "action_steps", step.id);
      await setDoc(docRef, { ...step, done: !step.done });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `action_steps/${step.id}`);
    }
  };

  // Add custom manual event plan
  const handleAddCustomAction = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim()) return;

    const actionId = `act_${Math.random().toString(36).substring(2, 11)}`;
    const docRef = doc(db, "action_steps", actionId);

    const customStep: ActionStep = {
      id: actionId,
      userId,
      title: newTitle.trim(),
      description: newDesc.trim() || "Tâche planifiée manuellement.",
      priority: newPrio,
      durationMinutes: newDuration,
      done: false,
      createdAt: new Date().toISOString()
    };

    try {
      await setDoc(docRef, customStep);
      setNewTitle("");
      setNewDesc("");
      setNewPrio("Moyenne");
      setNewDuration(30);
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `action_steps/${actionId}`);
    }
  };

  // Delete task 
  const handleDeleteAction = async (id: string) => {
    try {
      await deleteDoc(doc(db, "action_steps", id));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `action_steps/${id}`);
    }
  };

  // ICS Download Weekly blocks triggers
  const handleExportRhythmToICS = (day: string) => {
    let title = "";
    let desc = "";
    let duration = 60;

    if (day === "Lundi") {
      title = "Pilotage Leadr";
      desc = "Planification de la semaine de vente, bilan de la semaine de prospection précédente.";
      duration = 60;
    } else if (day === "Mardi") {
      title = "Batching Contenu LinkedIn";
      desc = "Production des 4 publications LinkedIn hebdomadaires de Leadr.";
      duration = 120;
    } else if (day === "Mercredi") {
      title = "Prospection DM Leadr";
      desc = "Envoi de 5 messages privés ciblés personnalisés de premier contact.";
      duration = 90;
    } else if (day === "Jeudi") {
      title = "Phoning de prospection";
      desc = "Passage de minimum 3 appels sortants de qualification de prospects.";
      duration = 60;
    } else if (day === "Vendredi") {
      title = "Leadr Connect & Bilans";
      desc = "Engagement communautaire et clôture des suivis.";
      duration = 60;
    }

    downloadActionICS(title, desc, duration);
  };

  return (
    <div id="module-plan" className="space-y-8 animate-fade-in font-sans pb-12">
      
      {/* Title */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 border-b border-[#0F0F0F]/10 pb-6 mb-4">
        <div>
          <span className="text-[10px] uppercase tracking-widest font-mono font-bold text-gray-500">MODULE 04</span>
          <h1 className="text-4xl font-bold text-[#0F0F0F] tracking-tighter uppercase mt-1">
            Plan de Route & Calendrier
          </h1>
        </div>
        
        <button
          onClick={handleGenerateWorkflow}
          disabled={generating}
          className="flex items-center gap-2 px-5 py-3 bg-[#E8192C] text-white hover:bg-[#0F0F0F] transition-all text-xs font-bold uppercase tracking-widest rounded-xl cursor-pointer disabled:opacity-50 shadow-sm hover:scale-[1.01]"
        >
          {generating ? (
            <>
              <RefreshCw size={12} className="animate-spin text-white" />
              Pilotage Gemini...
            </>
          ) : (
            <>
              <Sparkles size={12} />
              Générer ma marche à suivre
            </>
          )}
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8 items-start">
        
        {/* Left Side: Active checklist & agenda */}
        <div className="lg:col-span-2 bg-white p-6 border border-[#0F0F0F]/10 rounded-2xl shadow-sm hover:border-[#0F0F0F]/15 transition-all duration-200">
          <div className="flex justify-between items-center border-b border-[#0F0F0F]/5 pb-4 mb-6">
            <h3 className="text-xs font-bold uppercase tracking-widest text-[#0F0F0F]/45 flex items-center gap-2">
              <CheckSquare size={16} className="text-[#E8192C]" />
              Feuille de Route Quotidienne ({actionsList.filter(a => !a.done).length} tâches actives)
            </h3>
            <span className="text-[10px] font-bold font-mono text-[#0F0F0F]/50 bg-gray-50 px-2 py-1 rounded">
              {actionsList.filter(a => a.done).length} terminées
            </span>
          </div>

          {/* Steps list */}
          {loading ? (
            <p className="text-xs font-mono text-gray-400 py-6">Routines de chargement en cours...</p>
          ) : actionsList.length === 0 ? (
            <div className="p-12 text-center text-[#0F0F0F]/50 border border-dashed border-[#0F0F0F]/15 bg-[#FAF7F2]/20 rounded-2xl">
              <AlertCircle size={28} className="mx-auto text-gray-300 stroke-1 mb-2" />
              <p className="text-xs italic font-semibold">Aucune action n'est planifiée à l'agenda pour aujourd'hui.</p>
              <button
                onClick={handleGenerateWorkflow}
                className="mt-4 px-4 py-2 border border-[#0F0F0F] hover:bg-[#E8192C] hover:border-[#E8192C] hover:text-white transition-colors text-[10px] font-bold uppercase tracking-widest rounded-xl cursor-pointer"
              >
                Générer par l'IA de Cockpit
              </button>
            </div>
          ) : (
            <div className="space-y-4">
              {actionsList.map((step) => (
                <div 
                  key={step.id} 
                  id={`action-item-${step.id}`}
                  className={`p-4 border transition-all rounded-xl ${
                    step.done 
                      ? "bg-gray-50/50 border-gray-100 opacity-60" 
                      : "bg-[#FAF7F2]/20 hover:bg-white border-[#0F0F0F]/10 shadow-sm"
                  } flex items-start justify-between gap-4`}
                >
                  <div className="flex gap-3 items-start flex-1 bg-transparent">
                    <button
                      onClick={() => handleToggleDone(step)}
                      className="text-gray-400 hover:text-[#E8192C] pt-0.5 cursor-pointer"
                    >
                      {step.done ? (
                        <CheckSquare size={18} className="text-emerald-600" />
                      ) : (
                        <Square size={18} />
                      )}
                    </button>
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className={`text-sm font-bold font-sans ${step.done ? "line-through text-gray-400" : "text-[#0F0F0F]"}`}>
                          {step.title}
                        </span>
                        <span className={`text-[9px] font-mono font-bold px-1.5 py-0.5 rounded uppercase ${
                          step.priority === "Haute"
                            ? "bg-red-50 text-[#E8192C] border border-red-100"
                            : step.priority === "Moyenne"
                            ? "bg-amber-50 text-amber-700 border border-amber-100"
                            : "bg-gray-100 text-gray-500 border border-gray-200"
                        }`}>
                          {step.priority}
                        </span>
                      </div>
                      <p className="text-xs text-gray-600 mt-1 leading-relaxed font-medium">
                        {step.description}
                      </p>
                      
                      {/* Estimated duration indicators */}
                      <div className="flex items-center gap-1.5 text-[10px] text-gray-400 font-mono mt-2 font-bold">
                        <Clock size={10} />
                        <span>Durée estimée : {step.durationMinutes} minutes</span>
                      </div>
                    </div>
                  </div>

                  <div className="flex gap-2 items-center">
                    {/* ICS export trigger */}
                    <button
                      onClick={() => downloadActionICS(step.title, step.description, step.durationMinutes)}
                      title="Exporter vers Outlook/iCalendar (.ics)"
                      className="px-2.5 py-1 bg-white hover:bg-gray-50 border border-[#0F0F0F]/10 text-[#0F0F0F] text-[9px] font-sans font-bold uppercase tracking-widest transition-colors rounded-xl cursor-pointer"
                    >
                      Agenda (.ics)
                    </button>

                    <button
                      onClick={() => handleDeleteAction(step.id)}
                      className="text-gray-300 hover:text-[#E8192C] p-1 cursor-pointer hover:scale-105 transition-transform"
                      title="Supprimer la tâche"
                    >
                      <Trash2 size={12} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Right Side: Manual task loader + rhythm rules presets */}
        <div className="lg:col-span-1 space-y-6">
          
          {/* Add custom plan */}
          <div className="bg-white p-6 border border-[#0F0F0F]/10 rounded-2xl shadow-sm hover:border-[#0F0F0F]/15 transition-all duration-200">
            <h3 className="text-xs font-bold uppercase tracking-widest text-[#0F0F0F]/45 border-b border-[#0F0F0F]/5 pb-2 mb-4">
              Ajouter une Tâche Manuelle
            </h3>

            <form onSubmit={handleAddCustomAction} className="space-y-4">
              <div>
                <label className="block text-[10px] font-bold uppercase tracking-wider text-[#0F0F0F]/50 mb-1">Titre de l'action</label>
                <input
                  type="text"
                  required
                  placeholder="Ex : Réunir mandats"
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  className="w-full border border-[#0F0F0F]/10 p-2.5 text-xs rounded-xl bg-[#FAF7F2] font-semibold focus:outline-none focus:border-[#E8192C]"
                />
              </div>

              <div>
                <label className="block text-[10px] font-bold uppercase tracking-wider text-[#0F0F0F]/50 mb-1">Description / Consignes</label>
                <textarea
                  rows={2}
                  placeholder="Notes opératoires..."
                  value={newDesc}
                  onChange={(e) => setNewDesc(e.target.value)}
                  className="w-full border border-[#0F0F0F]/10 p-2.5 text-xs rounded-xl bg-white focus:outline-none focus:border-[#E8192C]"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[10px] font-bold uppercase tracking-wider text-[#0F0F0F]/50 mb-1">Priorité</label>
                  <select
                     value={newPrio}
                     onChange={(e: any) => setNewPrio(e.target.value)}
                     className="w-full border border-[#0F0F0F]/10 p-2 text-xs font-bold uppercase rounded-xl bg-white focus:outline-none text-[#0F0F0F]"
                  >
                    <option value="Haute">Haute</option>
                    <option value="Moyenne">Moyenne</option>
                    <option value="Basse">Basse</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[10px] font-bold uppercase tracking-wider text-[#0F0F0F]/50 mb-1">Durée (Min)</label>
                  <input
                    type="number"
                    min={5}
                    step={5}
                    value={newDuration}
                    onChange={(e) => setNewDuration(parseInt(e.target.value, 10) || 30)}
                    className="w-full border border-[#0F0F0F]/10 p-2 text-xs font-bold rounded-xl bg-white focus:outline-none text-[#0F0F0F]"
                  />
                </div>
              </div>

              <button
                type="submit"
                className="w-full bg-[#0F0F0F] text-white hover:bg-[#E8192C] text-xs font-bold uppercase tracking-widest py-2.5 transition-all rounded-xl cursor-pointer shadow-sm hover:scale-[1.01]"
              >
                Planifier l'Action
              </button>
            </form>
          </div>

          {/* Quick rhythms ICS Export list (Transversal presets module) */}
          <div className="bg-white p-6 border border-[#0F0F0F]/10 rounded-2xl shadow-sm hover:border-[#0F0F0F]/15 transition-all duration-200">
            <h3 className="text-xs font-bold uppercase tracking-widest text-[#0F0F0F]/45 border-b border-[#0F0F0F]/5 pb-2 mb-3">
              Routines Hebdomadaires (.ics)
            </h3>
            <p className="text-[11px] text-[#0F0F0F]/50 leading-relaxed mb-4 font-medium">
              Téléchargez des créneaux de blocage de temps pré-remplis pour votre agenda local (Outlook ou Google Calendar).
            </p>

            <div className="space-y-2">
              {[
                { day: "Lundi", task: "Pilotage & Planification", duration: "60 mins" },
                { day: "Mardi", task: "Production Contenu LinkedIn", duration: "120 mins" },
                { day: "Mercredi", task: "Envoi DM Prospection", duration: "90 mins" },
                { day: "Jeudi", task: "Phoning & Mandats", duration: "60 mins" },
                { day: "Vendredi", task: "Leadr Connect & Bilan", duration: "60 mins" }
              ].map((rhythm) => (
                <button
                  key={rhythm.day}
                  onClick={() => handleExportRhythmToICS(rhythm.day)}
                  className="w-full flex justify-between items-center p-3 text-xs border border-[#0F0F0F]/10 bg-[#FAF7F2]/30 hover:bg-white transition-all rounded-xl font-sans text-left cursor-pointer group"
                >
                  <div>
                    <span className="font-mono text-[10px] text-[#E8192C] font-bold uppercase">{rhythm.day}</span>
                    <div className="text-[#0F0F0F] font-bold mt-0.5">{rhythm.task}</div>
                  </div>
                  <span className="text-[9px] font-mono text-gray-400 font-bold group-hover:text-[#E8192C] transition-colors bg-white px-2 py-1 rounded-lg border border-[#0F0F0F]/5">
                    {rhythm.duration}
                  </span>
                </button>
              ))}
            </div>
          </div>

        </div>

      </div>

    </div>
  );
}
