import React, { useState, useEffect } from "react";
import { doc, getDoc, setDoc, onSnapshot } from "firebase/firestore";
import { db, handleFirestoreError, OperationType } from "../firebase";
import { WeeklyStats, Mandat } from "../types";
import { 
  ChevronRight, 
  Plus, 
  Minus, 
  CalendarDays, 
  Settings, 
  RefreshCw, 
  Briefcase, 
  TrendingUp, 
  CheckCircle,
  Clock,
  ArrowRight,
  UserCheck,
  Building
} from "lucide-react";

// Get current ISO format week ID
export function getWeekNumber(d: Date): string {
  const date = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  const dayNum = date.getUTCDay() || 7;
  date.setUTCDate(date.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(date.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil((((date.getTime() - yearStart.getTime()) / 86400000) + 1) / 7);
  return `${date.getUTCFullYear()}-W${weekNo.toString().padStart(2, '0')}`;
}

const DEFAULT_MANDATS: Mandat[] = [
  { name: "Ocean Oversight", status: "Actif" },
  { name: "Zest for Work", status: "À relancer" },
  { name: "Kleyling Transports", status: "En suivi" },
  { name: "Weinmann", status: "Actif" },
  { name: "NowBrains", status: "Actif" },
  { name: "NIRIS", status: "En suivi" },
];

const DAILY_FOCUSES: { [key: number]: { title: string; subtitle: string; desc: string } } = {
  1: { title: "Pilotage & Préparation", subtitle: "Lundi", desc: "Bilan complet de la semaine précédente, planification des objectifs hebdomadaires et revue stratégique du pipeline commercial." },
  2: { title: "Contenu & Batching LinkedIn", subtitle: "Mardi", desc: "Production intensive des 4 publications LinkedIn prévues pour la semaine en une seule session concentrée." },
  3: { title: "Prospection & Engagement DM", subtitle: "Mercredi", desc: "Rédaction et envoi de 5 messages privés ultra-personnalisés sur LinkedIn à vos prospects clés." },
  4: { title: "Phoning & Mandats Clients", subtitle: "Jeudi", desc: "Session d'appels téléphoniques (minimum 3 appels sortants qualifiés) et avancement des livrables mandats." },
  5: { title: "Leadr Connect & Bilan", subtitle: "Vendredi", desc: "Actions d'animation de la communauté franco-suisse Leadr et bouclage administratif de la semaine." },
  6: { title: "Repos de fin de semaine", subtitle: "Samedi", desc: "Profitez de votre week-end pour recharger vos énergies et déconnecter pleinement." },
  0: { title: "Repos de fin de semaine", subtitle: "Dimanche", desc: "Profitez de votre week-end pour recharger vos énergies et déconnecter pleinement." },
};

interface DashboardModuleProps {
  userId: string;
}

export default function DashboardModule({ userId }: DashboardModuleProps) {
  const [stats, setStats] = useState<WeeklyStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [newMandatName, setNewMandatName] = useState("");
  const [newMandatStatus, setNewMandatStatus] = useState<"Actif" | "À relancer" | "En suivi">("Actif");
  const [weekAlert, setWeekAlert] = useState<string | null>(null);

  const currentWeekId = getWeekNumber(new Date());
  const currentDayOfWeek = new Date().getDay(); // 0 is Sunday, 1 is Monday ... etc
  const dailyFocus = DAILY_FOCUSES[currentDayOfWeek];

  // Load or sync stats from Firestore
  useEffect(() => {
    if (!userId) return;
    const docId = `${userId}_${currentWeekId}`;
    const docRef = doc(db, "weekly_stats", docId);

    const unsubscribe = onSnapshot(docRef, async (snapshot) => {
      if (snapshot.exists()) {
        setStats(snapshot.data() as WeeklyStats);
        setLoading(false);
      } else {
        // Doc doesn't exist for current week, create initial one
        const initialStats: WeeklyStats = {
          id: docId,
          userId,
          weekId: currentWeekId,
          postsChecklist: { "Lundi": false, "Mardi": false, "Mercredi": false, "Jeudi": false },
          dmsSent: 0,
          callsMade: 0,
          meetingsObtained: 0,
          pipelineDmsSent: 0,
          pipelineRepliesReceived: 0,
          pipelineMeetingsSet: 0,
          mandats: DEFAULT_MANDATS,
          updatedAt: new Date().toISOString()
        };

        try {
          await setDoc(docRef, initialStats);
          setStats(initialStats);
        } catch (error) {
          handleFirestoreError(error, OperationType.CREATE, `weekly_stats/${docId}`);
        } finally {
          setLoading(false);
        }
      }
    }, (error) => {
      handleFirestoreError(error, OperationType.GET, `weekly_stats/${docId}`);
      setLoading(false);
    });

    // Detect if there were stats from another week to alert user
    const checkPreviousWeek = async () => {
      // Small logic lookup of previous settings could alert, but keeping it simple is best.
    };
    checkPreviousWeek();

    return () => unsubscribe();
  }, [userId, currentWeekId]);

  // Save changes to Firestore
  const updateStats = async (updated: Partial<WeeklyStats>) => {
    if (!stats || !userId) return;
    const docId = stats.id;
    const docRef = doc(db, "weekly_stats", docId);
    const finalData = {
      ...stats,
      ...updated,
      updatedAt: new Date().toISOString()
    };
    setStats(finalData); // optimistic update
    try {
      await setDoc(docRef, finalData);
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `weekly_stats/${docId}`);
    }
  };

  // Metric Adjusters
  const changeVal = (field: "dmsSent" | "callsMade" | "meetingsObtained", amount: number) => {
    if (!stats) return;
    const newVal = Math.max(0, stats[field] + amount);
    updateStats({ [field]: newVal });
  };

  const changePipelineVal = (field: "pipelineDmsSent" | "pipelineRepliesReceived" | "pipelineMeetingsSet", amount: number) => {
    if (!stats) return;
    const newVal = Math.max(0, stats[field] + amount);
    updateStats({ [field]: newVal });
  };

  const toggleChecklist = (day: string) => {
    if (!stats) return;
    const nextChecklist = {
      ...stats.postsChecklist,
      [day]: !stats.postsChecklist[day]
    };
    updateStats({ postsChecklist: nextChecklist });
  };

  // Reset Weekly Metrics with validation dialogue
  const handleReset = () => {
    if (!stats) return;
    const conf = window.confirm("Confirmez-vous la réinitialisation complète des compteurs pour cette semaine ?");
    if (conf) {
      updateStats({
        postsChecklist: { "Lundi": false, "Mardi": false, "Mercredi": false, "Jeudi": false },
        dmsSent: 0,
        callsMade: 0,
        meetingsObtained: 0,
        pipelineDmsSent: 0,
        pipelineRepliesReceived: 0,
        pipelineMeetingsSet: 0,
      });
    }
  };

  // Add client mandat
  const handleAddMandat = (e: React.FormEvent) => {
    e.preventDefault();
    if (!stats || !newMandatName.trim()) return;
    const updatedMandats = [
      ...stats.mandats,
      { name: newMandatName.trim(), status: newMandatStatus }
    ];
    updateStats({ mandats: updatedMandats });
    setNewMandatName("");
  };

  // Edit simple status of client mandat
  const handleUpdateMandatStatus = (index: number, newStatus: "Actif" | "À relancer" | "En suivi") => {
    if (!stats) return;
    const updatedMandats = [...stats.mandats];
    updatedMandats[index] = { ...updatedMandats[index], status: newStatus };
    updateStats({ mandats: updatedMandats });
  };

  // Remove mandat
  const handleRemoveMandat = (index: number) => {
    if (!stats) return;
    const updatedMandats = stats.mandats.filter((_, i) => i !== index);
    updateStats({ mandats: updatedMandats });
  };

  if (loading || !stats) {
    return (
      <div id="dashboard-loading" className="flex items-center justify-center min-h-[50vh]">
        <div className="w-8 h-8 rounded-full border-2 border-[#1F1F1F] border-t-transparent animate-spin"></div>
      </div>
    );
  }

  // Compute calculated metrics
  const postsCount = Object.values(stats.postsChecklist).filter(Boolean).length;
  const postsPercent = Math.min(100, Math.round((postsCount / 4) * 100));
  const dmsPercent = Math.min(100, Math.round((stats.dmsSent / 15) * 100));
  const callsPercent = Math.min(100, Math.round((stats.callsMade / 3) * 100));

  const currentDayName = dailyFocus?.subtitle || "Aujourd'hui";
  const currentDayTitle = dailyFocus?.title || "";
  const formattedDate = new Date().toLocaleDateString("fr-FR", { day: 'numeric', month: 'long', year: 'numeric' });

  return (
    <div id="module-dashboard" className="space-y-8 animate-fade-in font-sans selection:bg-red-100 pb-12">
      
      {/* Header Section */}
      <header className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-4 pb-6 border-b border-[#0F0F0F]/10">
        <div>
          <h1 className="text-4xl font-bold tracking-tighter uppercase text-[#0F0F0F]">Focus du jour</h1>
          <p className="text-base text-[#E8192C] font-bold mt-1">
            {currentDayName} — {currentDayTitle}
          </p>
        </div>
        <div className="flex flex-col items-start md:items-end gap-2 shrink-0">
          <div className="text-left md:text-right">
            <span className="text-[10px] font-bold uppercase tracking-widest text-[#0F0F0F]/40 block">
              SEMAINE {stats.weekId.split("-W")[1] || stats.weekId}
            </span>
            <span className="text-sm font-bold block text-[#0F0F0F]">
              {formattedDate}
            </span>
          </div>
          <button
            onClick={handleReset}
            className="flex items-center gap-1.5 px-3 py-1 border border-[#0F0F0F]/20 hover:border-[#E8192C] hover:bg-[#E8192C] hover:text-white transition-all text-[9.5px] font-bold uppercase tracking-wider cursor-pointer bg-white text-gray-500 rounded-none shrink-0"
          >
            <RefreshCw size={10} />
            Réinitialiser les compteurs
          </button>
        </div>
      </header>

      {/* Focus de la journée - elegant description card */}
      <div id="focus-of-the-day" className="bg-white border-l-4 border-[#E8192C] p-6 rounded-r-2xl border border-gray-200/50 shadow-sm">
        <span className="text-[10px] font-bold uppercase tracking-widest text-[#E8192C] block mb-1">
          RECOMMANDATION LEADR • ÉLIGIBILITÉ SUISSE
        </span>
        <p className="text-sm text-gray-600 leading-relaxed font-medium">
          {dailyFocus?.desc}
        </p>
      </div>

      {/* Grid of Main Manual KPIs */}
      <div id="weekly-kpis-grid" className="grid grid-cols-1 md:grid-cols-4 gap-6">
        
        {/* Metric 1: Posts LinkedIn */}
        <div className="rounded-2xl bg-white border border-[#0F0F0F]/10 p-6 flex flex-col justify-between shadow-sm hover:border-[#0F0F0F]/20 transition-all duration-200">
          <div>
            <p className="text-xs font-bold uppercase tracking-widest text-[#0F0F0F]/40">Posts LinkedIn</p>
            <div className="flex items-baseline space-x-2 py-2">
              <span className="text-5xl font-bold tracking-tight text-[#0F0F0F]">{postsCount.toString().padStart(2, '0')}</span>
              <span className="text-xl text-[#0F0F0F]/25">/ 04</span>
            </div>
            {/* Progress bar */}
            <div className="h-1.5 w-full bg-[#0F0F0F]/5 rounded-full overflow-hidden mb-4">
              <div className="h-full bg-[#E8192C] transition-all duration-300" style={{ width: `${postsPercent}%` }}></div>
            </div>
          </div>
          
          {/* Days checklist */}
          <div className="space-y-2 pt-3 border-t border-[#0F0F0F]/5">
            {["Lundi", "Mardi", "Mercredi", "Jeudi"].map((day) => (
              <label key={day} className="flex items-center justify-between text-xs text-[#0F0F0F]/70 cursor-pointer select-none py-0.5 hover:text-[#0F0F0F] transition-colors">
                <span className="font-semibold">{day}</span>
                <input
                  type="checkbox"
                  checked={stats.postsChecklist[day] || false}
                  onChange={() => toggleChecklist(day)}
                  className="w-4 h-4 accent-[#E8192C] cursor-pointer"
                />
              </label>
            ))}
          </div>
        </div>

        {/* Metric 2: DMs LinkedIn Envoyés */}
        <div className="rounded-2xl bg-white border border-[#0F0F0F]/10 p-6 flex flex-col justify-between shadow-sm hover:border-[#0F0F0F]/20 transition-all duration-200">
          <div>
            <p className="text-xs font-bold uppercase tracking-widest text-[#0F0F0F]/40">DMs LinkedIn</p>
            <div className="flex items-baseline space-x-2 py-2">
              <span className="text-5xl font-bold tracking-tight text-[#0F0F0F]">{stats.dmsSent.toString().padStart(2, '0')}</span>
              <span className="text-xl text-[#0F0F0F]/25">/ 15</span>
            </div>
            {/* Progress bar */}
            <div className="h-1.5 w-full bg-[#0F0F0F]/5 rounded-full overflow-hidden mb-4">
              <div className="h-full bg-[#E8192C] transition-all duration-300" style={{ width: `${dmsPercent}%` }}></div>
            </div>
          </div>
          
          <div>
            <p className="text-[10px] text-[#0F0F0F]/50 font-bold uppercase mb-3 tracking-wide">Goal: 15 / semaine</p>
            <div className="flex gap-2">
              <button
                onClick={() => changeVal("dmsSent", -1)}
                className="flex-1 py-1.5 bg-white border border-[#0F0F0F]/10 hover:bg-gray-50 flex justify-center text-[#0F0F0F] cursor-pointer transition-colors"
              >
                <Minus size={14} />
              </button>
              <button
                onClick={() => changeVal("dmsSent", 1)}
                className="flex-1 py-1.5 bg-[#0F0F0F] text-white hover:bg-[#E8192C] flex justify-center cursor-pointer transition-colors"
              >
                <Plus size={14} />
              </button>
            </div>
          </div>
        </div>

        {/* Metric 3: Appels Sortants */}
        <div className="rounded-2xl bg-white border border-[#0F0F0F]/10 p-6 flex flex-col justify-between shadow-sm hover:border-[#0F0F0F]/20 transition-all duration-200">
          <div>
            <p className="text-xs font-bold uppercase tracking-widest text-[#0F0F0F]/40">Appels Sortants</p>
            <div className="flex items-baseline space-x-2 py-2">
              <span className="text-5xl font-bold tracking-tight text-[#0F0F0F]">{stats.callsMade.toString().padStart(2, '0')}</span>
              <span className="text-xl text-[#0F0F0F]/25">/ 03</span>
            </div>
            {/* Progress bar */}
            <div className="h-1.5 w-full bg-[#0F0F0F]/5 rounded-full overflow-hidden mb-4">
              <div className="h-full bg-[#0F0F0F] transition-all duration-300" style={{ width: `${callsPercent}%` }}></div>
            </div>
          </div>

          <div>
            <p className="text-[10px] text-[#0F0F0F]/50 font-bold uppercase mb-3 tracking-wide">Goal: 3 qualifiés</p>
            <div className="flex gap-2">
              <button
                onClick={() => changeVal("callsMade", -1)}
                className="flex-1 py-1.5 bg-white border border-[#0F0F0F]/10 hover:bg-gray-50 flex justify-center text-[#0F0F0F] cursor-pointer transition-colors"
              >
                <Minus size={14} />
              </button>
              <button
                onClick={() => changeVal("callsMade", 1)}
                className="flex-1 py-1.5 bg-[#0F0F0F] text-white hover:bg-[#E8192C] flex justify-center cursor-pointer transition-colors"
              >
                <Plus size={14} />
              </button>
            </div>
          </div>
        </div>

        {/* Metric 4: RDV obtenus - HIGHLIGHTED */}
        <div className="rounded-2xl bg-white border-2 border-[#E8192C] p-6 flex flex-col justify-between shadow-md hover:shadow-lg transition-all duration-200">
          <div>
            <p className="text-xs font-bold uppercase tracking-widest text-[#E8192C]">Rendez-vous Suisse</p>
            <div className="flex items-baseline space-x-2 py-2">
              <span className="text-5xl font-bold tracking-tight text-[#E8192C]">{stats.meetingsObtained.toString().padStart(2, '0')}</span>
              <span className="text-xs text-[#0F0F0F]/40 font-bold uppercase tracking-wider">RDV obtenu</span>
            </div>
            <div className="h-1.5 w-full bg-[#E8192C]/10 rounded-full overflow-hidden mb-4">
              <div className="h-full bg-[#E8192C]" style={{ width: stats.meetingsObtained > 0 ? "100%" : "0%" }}></div>
            </div>
          </div>

          <div>
            <p className="text-[10px] text-[#E8192C] font-bold uppercase mb-3 tracking-wide">Objectif ultime</p>
            <div className="flex gap-2">
              <button
                onClick={() => changeVal("meetingsObtained", -1)}
                className="flex-1 py-1.5 bg-white border border-[#E8192C] text-[#E8192C] hover:bg-red-50 flex justify-center cursor-pointer transition-colors font-bold text-xs"
              >
                <Minus size={14} />
              </button>
              <button
                onClick={() => changeVal("meetingsObtained", 1)}
                className="flex-1 py-1.5 bg-[#E8192C] text-white hover:bg-[#0F0F0F] flex justify-center cursor-pointer transition-all duration-200 font-bold text-xs"
              >
                <Plus size={14} />
              </button>
            </div>
          </div>
        </div>

      </div>

      {/* Mini Pipeline Block & Active Mandats Client */}
      <div id="sub-dashboard-grid" className="grid grid-cols-1 md:grid-cols-3 gap-6">
        
        {/* Left Side: Mini commercial Pipeline */}
        <div id="mini-pipeline-panel" className="rounded-2xl bg-[#0F0F0F] p-8 text-white md:col-span-1 shadow-xl flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-2 mb-6 border-b border-white/10 pb-4">
              <TrendingUp size={16} className="text-[#E8192C]" />
              <h3 className="text-xs font-bold uppercase tracking-widest text-white/75">
                Pipeline Commercial
              </h3>
            </div>

            <div className="space-y-6">
              
              {/* Step 1: DMs envoyés */}
              <div className="relative flex flex-col">
                <div className="flex justify-between items-center text-xs font-semibold mb-2">
                  <span className="text-white/60">DMs Envoyés</span>
                  <span className="text-2xl font-bold tracking-tight text-white">{stats.pipelineDmsSent}</span>
                </div>
                <div className="flex gap-1.5">
                  <button 
                    onClick={() => changePipelineVal("pipelineDmsSent", -1)}
                    className="px-2 py-1 border border-white/20 text-white/70 hover:bg-white hover:text-[#0F0F0F] text-xs font-bold transition-all cursor-pointer"
                  >
                    -
                  </button>
                  <button 
                    onClick={() => changePipelineVal("pipelineDmsSent", 1)}
                    className="px-3 py-1 bg-[#E8192C] text-white hover:bg-white hover:text-black text-xs font-bold transition-all cursor-pointer animate-pulse"
                  >
                    +
                  </button>
                </div>
              </div>

              {/* Step 2: Réponses Reçues */}
              <div className="relative flex flex-col pt-3 border-t border-white/5">
                <div className="flex justify-between items-center text-xs font-semibold mb-2">
                  <span className="text-white/60">Réponses Reçues</span>
                  <span className="text-2xl font-bold tracking-tight text-white">{stats.pipelineRepliesReceived}</span>
                </div>
                <div className="flex gap-1.5">
                  <button 
                    onClick={() => changePipelineVal("pipelineRepliesReceived", -1)}
                    className="px-2 py-1 border border-white/20 text-white/70 hover:bg-white hover:text-[#0F0F0F] text-xs font-bold transition-all cursor-pointer"
                  >
                    -
                  </button>
                  <button 
                    onClick={() => changePipelineVal("pipelineRepliesReceived", 1)}
                    className="px-3 py-1 bg-white text-[#0F0F0F] hover:bg-[#E8192C] hover:text-white text-xs font-bold transition-all cursor-pointer"
                  >
                    +
                  </button>
                </div>
              </div>

              {/* Step 3: RDVs Fixés */}
              <div className="relative flex flex-col pt-3 border-t border-white/5">
                <div className="flex justify-between items-center text-xs font-semibold mb-2">
                  <span className="text-white/60">RDVs Fixés</span>
                  <span className="text-2xl font-bold tracking-tight text-[#E8192C]">{stats.pipelineMeetingsSet}</span>
                </div>
                <div className="flex gap-1.5">
                  <button 
                    onClick={() => changePipelineVal("pipelineMeetingsSet", -1)}
                    className="px-2 py-1 border border-white/20 text-white/70 hover:bg-white hover:text-[#0F0F0F] text-xs font-bold transition-all cursor-pointer"
                  >
                    -
                  </button>
                  <button 
                    onClick={() => changePipelineVal("pipelineMeetingsSet", 1)}
                    className="px-3 py-1 bg-[#E8192C] text-white hover:bg-white hover:text-[#0F0F0F] text-xs font-bold transition-all cursor-pointer"
                  >
                    +
                  </button>
                </div>
              </div>

            </div>
          </div>
        </div>

        {/* Right Side: Mandats Clients Actifs (2-column layout width) */}
        <div id="mandats-client-panel" className="rounded-2xl bg-white border border-[#0F0F0F]/10 p-6 md:col-span-2 shadow-sm flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-6 border-b border-black/5 pb-4">
              <div className="flex items-center gap-2">
                <Briefcase size={16} className="text-[#E8192C]" />
                <h3 className="text-sm font-sans font-bold uppercase tracking-wider text-[#0F0F0F]">
                  Mandats Clients Actifs ({stats.mandats.length})
                </h3>
              </div>
            </div>

            {/* List of Mandats */}
            <div className="overflow-x-auto mb-6">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-[#0F0F0F]/10 text-[#0F0F0F]/40 font-mono tracking-wider uppercase">
                    <th className="pb-3 font-bold">Entreprise Client</th>
                    <th className="pb-3 font-bold">Statut Relationnel</th>
                    <th className="pb-3 font-bold text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#0F0F0F]/5">
                  {stats.mandats.map((mandat, idx) => (
                    <tr key={idx} className="group hover:bg-[#FAF7F2]/50 transition-colors">
                      <td className="py-3.5 font-bold text-sm text-[#0F0F0F]">
                        {mandat.name}
                      </td>
                      <td className="py-3.5">
                        <select
                          value={mandat.status}
                          onChange={(e) => handleUpdateMandatStatus(idx, e.target.value as any)}
                          className={`text-xs font-bold uppercase border-none bg-transparent hover:underline focus:outline-none p-1 rounded cursor-pointer ${
                            mandat.status === "Actif"
                              ? "text-emerald-600 bg-emerald-50 px-2 py-1 rounded"
                              : mandat.status === "À relancer"
                              ? "text-[#E8192C] bg-red-50 px-2 py-1 rounded"
                              : "text-amber-600 bg-amber-50 px-2 py-1 rounded"
                          }`}
                        >
                          <option value="Actif">Actif</option>
                          <option value="À relancer">À relancer</option>
                          <option value="En suivi">En suivi</option>
                        </select>
                      </td>
                      <td className="py-3.5 text-right">
                        <button
                          onClick={() => handleRemoveMandat(idx)}
                          className="text-gray-400 hover:text-[#E8192C] text-[10px] font-mono tracking-wider transition-colors uppercase cursor-pointer"
                        >
                          Supprimer
                        </button>
                      </td>
                    </tr>
                  ))}
                  {stats.mandats.length === 0 && (
                    <tr>
                      <td colSpan={3} className="py-8 text-center text-[#0F0F0F]/45 font-mono italic">
                        Aucun mandat client enregistré.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Mandat adding row at the bottom of the card, neat and polished */}
          <div className="pt-4 border-t border-[#0F0F0F]/10">
            <p className="text-[10px] font-bold uppercase tracking-widest text-[#0F0F0F]/40 mb-2">Ajouter un nouveau mandat client</p>
            <form onSubmit={handleAddMandat} className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                placeholder="Nom du mandat (ex: NIRIS)..."
                value={newMandatName}
                onChange={(e) => setNewMandatName(e.target.value)}
                className="flex-1 border border-[#0F0F0F]/10 p-2.5 text-xs font-sans rounded-none focus:outline-none focus:border-[#E8192C] bg-white text-[#0F0F0F]"
              />
              <select
                value={newMandatStatus}
                onChange={(e) => setNewMandatStatus(e.target.value as any)}
                className="border border-[#0F0F0F]/10 p-2.5 text-xs font-bold uppercase rounded-none focus:outline-none bg-white text-[#0F0F0F]"
              >
                <option value="Actif">Actif</option>
                <option value="À relancer">À relancer</option>
                <option value="En suivi">En suivi</option>
              </select>
              <button
                type="submit"
                className="bg-[#0F0F0F] text-white hover:bg-[#E8192C] text-xs font-bold uppercase tracking-widest py-2.5 px-6 rounded-none transition-colors cursor-pointer"
              >
                Ajouter
              </button>
            </form>
          </div>
        </div>

      </div>

    </div>
  );
}
