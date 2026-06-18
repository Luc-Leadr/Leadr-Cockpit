import React, { useState, useEffect } from "react";
import { collection, query, where, onSnapshot, doc, setDoc, deleteDoc, orderBy } from "firebase/firestore";
import { db, handleFirestoreError, OperationType } from "../firebase";
import { SavedDM } from "../types";
import { 
  Sparkles, 
  Copy, 
  Check, 
  Bookmark, 
  Trash2, 
  RefreshCw, 
  Terminal, 
  ArrowRight,
  ExternalLink,
  MessageSquare
} from "lucide-react";

interface GeneratorModuleProps {
  userId: string;
  prefilledProspect?: {
    prenom: string;
    nom: string;
    entreprise: string;
    poste: string;
    secteur: string;
    taille: string;
    details?: string;
  } | null;
  onClearPrefill?: () => void;
}

export default function GeneratorModule({ userId, prefilledProspect, onClearPrefill }: GeneratorModuleProps) {
  // Input fields
  const [prenom, setPrenom] = useState("");
  const [nom, setNom] = useState("");
  const [entreprise, setEntreprise] = useState("");
  const [poste, setPoste] = useState("");
  const [secteur, setSecteur] = useState("");
  const [taille, setTaille] = useState("");
  const [source, setSource] = useState("");
  const [details, setDetails] = useState("");

  // Operational states
  const [generating, setGenerating] = useState(false);
  const [resultMessage, setResultMessage] = useState("");
  const [copied, setCopied] = useState(false);
  const [savedDMs, setSavedDMs] = useState<SavedDM[]>([]);
  const [loadingSaved, setLoadingSaved] = useState(true);
  const [errorLocal, setErrorLocal] = useState<string | null>(null);

  // Apply prefill hook from Module 3 (Bases prospects)
  useEffect(() => {
    if (prefilledProspect) {
      setPrenom(prefilledProspect.prenom || "");
      setNom(prefilledProspect.nom || "");
      setEntreprise(prefilledProspect.entreprise || "");
      setPoste(prefilledProspect.poste || "");
      setSecteur(prefilledProspect.secteur || "");
      setTaille(prefilledProspect.taille || "");
      setDetails(prefilledProspect.details || "");
      setSource("Base Prospects Leadr");
      
      // Consume prefill
      if (onClearPrefill) onClearPrefill();
    }
  }, [prefilledProspect]);

  // Load saved DMs from Firestore
  useEffect(() => {
    if (!userId) return;
    const q = query(
      collection(db, "saved_dms"),
      where("userId", "==", userId)
    );

    const unsubscribe = onSnapshot(q, (snapshot) => {
      const docsList: SavedDM[] = [];
      snapshot.forEach((d) => {
        docsList.push({ id: d.id, ...d.data() } as SavedDM);
      });
      // Sort client-side by createdAt descending to keep things lightning-fast and bypass multi-field query index prerequisites
      docsList.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
      
      setSavedDMs(docsList);
      setLoadingSaved(false);
    }, (error) => {
      handleFirestoreError(error, OperationType.LIST, "saved_dms");
      setLoadingSaved(false);
    });

    return () => unsubscribe();
  }, [userId]);

  // Call server Express route to query Gemini
  const handleGenerate = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!prenom.trim() || !nom.trim() || !entreprise.trim() || !poste.trim()) {
      setErrorLocal("Veuillez remplir les informations obligatoires de base (Prénom, Nom, Entreprise et Poste).");
      return;
    }

    setGenerating(true);
    setErrorLocal(null);
    setResultMessage("");

    try {
      const response = await fetch("/api/generate-dm", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prenom, nom, entreprise, poste, secteur, taille, source, details })
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData?.error || "Une erreur est survenue lors de l'appel d'IA.");
      }

      const resData = await response.json();
      setResultMessage(resData?.text || "");
    } catch (err: any) {
      setErrorLocal(err?.message || "Erreur de génération.");
      console.error(err);
    } finally {
      setGenerating(false);
    }
  };

  const handleCopy = (text: string) => {
    navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  // Persist generated message inside saved_dms
  const handleSaveDM = async () => {
    if (!resultMessage.trim() || !userId) return;
    const dmId = `dm_${Math.random().toString(36).substring(2, 11)}`;
    const docRef = doc(db, "saved_dms", dmId);
    
    const newDM: SavedDM = {
      id: dmId,
      userId,
      prospectName: `${prenom} ${nom}`,
      entreprise,
      poste,
      secteur,
      message: resultMessage,
      createdAt: new Date().toISOString()
    };

    try {
      await setDoc(docRef, newDM);
      alert("Message enregistré avec succès ! Retrouvez-le dans la liste ci-dessous.");
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `saved_dms/${dmId}`);
    }
  };

  // Remove saved DM template
  const handleDeleteDM = async (dmId: string) => {
    const doubleCheck = window.confirm("Confirmez-vous la suppression de ce message enregistré ?");
    if (!doubleCheck) return;
    try {
      await deleteDoc(doc(db, "saved_dms", dmId));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `saved_dms/${dmId}`);
    }
  };

  return (
    <div id="module-generator" className="space-y-8 animate-fade-in font-sans pb-12">
      
      {/* Module Title */}
      <div className="border-b border-[#0F0F0F]/10 pb-6 mb-4">
        <span className="text-[10px] uppercase tracking-widest font-mono font-bold text-gray-500">MODULE 02</span>
        <h1 className="text-4xl font-bold text-[#0F0F0F] tracking-tighter uppercase mt-1">
          Générateur de DM LinkedIn
        </h1>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8 items-start">
        
        {/* Left Grid: Input attributes Form (Col span 1) */}
        <div className="lg:col-span-1 bg-white p-6 border border-[#0F0F0F]/10 rounded-2xl shadow-sm hover:border-[#0F0F0F]/15 transition-all duration-200">
          <form onSubmit={handleGenerate} className="space-y-4">
            <h3 className="text-xs font-bold uppercase tracking-widest text-[#0F0F0F]/40 border-b border-[#0F0F0F]/5 pb-2 mb-4">
              Identité de la cible
            </h3>

            {/* Prenom + Nom Row */}
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[10px] font-bold uppercase tracking-wider text-[#0F0F0F]/50 mb-1">
                  Prénom <span className="text-[#E8192C]">*</span>
                </label>
                <input
                  type="text"
                  required
                  placeholder="Luc"
                  value={prenom}
                  onChange={(e) => setPrenom(e.target.value)}
                  className="w-full border border-[#0F0F0F]/10 p-2.5 text-xs rounded-xl bg-[#FAF7F2] font-semibold focus:outline-none focus:border-[#E8192C]"
                />
              </div>
              <div>
                <label className="block text-[10px] font-bold uppercase tracking-wider text-[#0F0F0F]/50 mb-1">
                  Nom <span className="text-[#E8192C]">*</span>
                </label>
                <input
                  type="text"
                  required
                  placeholder="Rohmer"
                  value={nom}
                  onChange={(e) => setNom(e.target.value)}
                  className="w-full border border-[#0F0F0F]/10 p-2.5 text-xs rounded-xl bg-[#FAF7F2] font-semibold focus:outline-none focus:border-[#E8192C]"
                />
              </div>
            </div>

            {/* Entreprise */}
            <div>
              <label className="block text-[10px] font-bold uppercase tracking-wider text-[#0F0F0F]/50 mb-1">
                Entreprise <span className="text-[#E8192C]">*</span>
              </label>
              <input
                type="text"
                required
                placeholder="Ex : Ocean Oversight"
                value={entreprise}
                onChange={(e) => setEntreprise(e.target.value)}
                className="w-full border border-[#0F0F0F]/10 p-2.5 text-xs rounded-xl bg-[#FAF7F2] font-semibold focus:outline-none focus:border-[#E8192C]"
              />
            </div>

            {/* Poste */}
            <div>
              <label className="block text-[10px] font-bold uppercase tracking-wider text-[#0F0F0F]/50 mb-1">
                Poste / Titre <span className="text-[#E8192C]">*</span>
              </label>
              <input
                type="text"
                required
                placeholder="Ex : Fondateur & CEO"
                value={poste}
                onChange={(e) => setPoste(e.target.value)}
                className="w-full border border-[#0F0F0F]/10 p-2.5 text-xs rounded-xl bg-[#FAF7F2] font-semibold focus:outline-none focus:border-[#E8192C]"
              />
            </div>

            {/* Secteur */}
            <div>
              <label className="block text-[10px] font-bold uppercase tracking-wider text-[#0F0F0F]/50 mb-1">
                Secteur d'activité
              </label>
              <input
                type="text"
                placeholder="Ex : Ingénierie industrielle"
                value={secteur}
                onChange={(e) => setSecteur(e.target.value)}
                className="w-full border border-[#0F0F0F]/10 p-2.5 text-xs rounded-xl bg-white focus:outline-none focus:border-[#E8192C] text-[#0F0F0F]"
              />
            </div>

            {/* Taille de l'entreprise */}
            <div>
              <label className="block text-[10px] font-bold uppercase tracking-wider text-[#0F0F0F]/50 mb-1">
                Taille d'entreprise (Salariés)
              </label>
              <select
                value={taille}
                onChange={(e) => setTaille(e.target.value)}
                className="w-full border border-[#0F0F0F]/10 p-2.5 text-xs rounded-xl bg-white focus:outline-none text-[#0F0F0F]"
              >
                <option value="">Sélectionner la taille...</option>
                <option value="10 à 50">10 à 50 salariés</option>
                <option value="50 à 200">50 à 200 salariés</option>
                <option value="200 à 500">200 à 500 salariés</option>
                <option value="500 et plus">500 salariés et plus</option>
              </select>
            </div>

            {/* Source */}
            <div>
              <label className="block text-[10px] font-bold uppercase tracking-wider text-[#0F0F0F]/50 mb-1">
                Comment l'avez-vous trouvé ? (Source)
              </label>
              <input
                type="text"
                placeholder="Ex : Post sur la logistique transfrontalière"
                value={source}
                onChange={(e) => setSource(e.target.value)}
                className="w-full border border-[#0F0F0F]/10 p-2.5 text-xs rounded-xl bg-white focus:outline-none focus:border-[#E8192C] text-[#0F0F0F]"
              />
            </div>

            {/* Ce qui m'a attiré dans leur profil (Hooks) */}
            <div>
              <label className="block text-[10px] font-bold uppercase tracking-wider text-[#0F0F0F]/50 mb-1">
                Ce qui m'a attiré sur son profil (Hook)
              </label>
              <textarea
                rows={3}
                placeholder="Ex : Leur forte expertise robotique et leur volonté récente d'exporter en zone germanophone..."
                value={details}
                onChange={(e) => setDetails(e.target.value)}
                className="w-full border border-[#0F0F0F]/10 p-2.5 text-xs rounded-xl bg-white focus:outline-none focus:border-[#E8192C] text-[#0F0F0F]"
              />
            </div>

            {errorLocal && (
              <p className="text-xs text-[#E8192C] font-mono leading-relaxed bg-red-50 p-3 border-l-4 border-[#E8192C] rounded-r">
                {errorLocal}
              </p>
            )}

            <button
              type="submit"
              disabled={generating}
              className="w-full flex items-center justify-center gap-2 bg-[#0F0F0F] text-white hover:bg-[#E8192C] py-3 text-xs font-bold uppercase tracking-widest rounded-xl cursor-pointer disabled:opacity-50 transition-all shadow-sm"
            >
              {generating ? (
                <>
                  <RefreshCw className="animate-spin text-white" size={14} />
                  Génération en Cours...
                </>
              ) : (
                <>
                  <Sparkles size={14} />
                  Générer le DM LinkedIn
                </>
              )}
            </button>
          </form>
        </div>

        {/* Right Grid: Generation output display (Col span 2) */}
        <div id="generation-output-panel" className="lg:col-span-2 space-y-6">
          <div className="bg-white p-6 border border-[#0F0F0F]/10 rounded-2xl shadow-sm min-h-[350px] flex flex-col justify-between hover:border-[#0F0F0F]/15 transition-all duration-200">
            <div>
              <div className="flex justify-between items-center border-b border-[#0F0F0F]/5 pb-3 mb-4">
                <div className="flex items-center gap-2">
                  <MessageSquare size={14} className="text-[#E8192C]" />
                  <span className="text-[10px] font-bold uppercase tracking-widest text-[#0F0F0F]/45">
                    Message Outbound Généré par Gemini
                  </span>
                </div>
                {resultMessage && (
                  <span className="text-[10px] font-mono text-[#0F0F0F]/45 font-semibold bg-gray-50 px-2 py-1 rounded">
                    {resultMessage.length} car. • ~{Math.round(resultMessage.length / 5)} mots
                  </span>
                )}
              </div>

              {resultMessage ? (
                <div id="compiled-dm-preview" className="text-sm font-sans text-gray-805 leading-relaxed bg-[#FAF7F2] p-5 border border-dashed border-[#E8192C]/20 rounded-xl whitespace-pre-wrap select-text selection:bg-[#E8192C] selection:text-white">
                  {resultMessage}
                </div>
              ) : (
                <div className="h-[200px] flex flex-col items-center justify-center text-center text-[#0F0F0F]/40">
                  <Sparkles size={32} className="stroke-1 mb-2 text-[#E8192C] opacity-75" />
                  <p className="text-xs italic font-medium max-w-sm">
                    Remplissez le formulaire de gauche et cliquez sur "Générer" pour composer un message de premier contact ultra-ciblé.
                  </p>
                </div>
              )}
            </div>

            {resultMessage && (
              <div className="flex flex-col sm:flex-row gap-3 pt-6 border-t border-[#0F0F0F]/5">
                <button
                  onClick={() => handleCopy(resultMessage)}
                  className="flex-1 flex items-center justify-center gap-2 py-2.5 border border-[#0F0F0F] text-xs font-bold uppercase tracking-widest text-[#0F0F0F] hover:bg-gray-50 rounded-xl cursor-pointer transition-colors"
                >
                  {copied ? (
                    <>
                      <Check size={14} className="text-emerald-700" />
                      Copié !
                    </>
                  ) : (
                    <>
                      <Copy size={14} />
                      Copier le DM
                    </>
                  )}
                </button>
                <button
                  onClick={handleSaveDM}
                  className="flex-1 flex items-center justify-center gap-2 py-2.5 bg-[#0F0F0F] hover:bg-[#E8192C] text-white text-xs font-bold uppercase tracking-widest rounded-xl cursor-pointer transition-colors"
                >
                  <Bookmark size={14} />
                  Sauvegarder dans Cockpit
                </button>
              </div>
            )}
          </div>

          {/* Subcollection: Saved DMs archives */}
          <div id="saved-dms-panel" className="bg-white p-6 border border-[#0F0F0F]/10 rounded-2xl shadow-sm hover:border-[#0F0F0F]/15 transition-all duration-200">
            <h3 className="text-xs font-bold uppercase tracking-widest text-[#0F0F0F]/40 border-b border-[#0F0F0F]/5 pb-2 mb-4">
              Messages Récemment Sauvegardés ({savedDMs.length})
            </h3>

            {loadingSaved ? (
              <p className="text-xs font-mono text-gray-400 py-4">Chargement des archives...</p>
            ) : savedDMs.length === 0 ? (
              <p className="text-xs italic text-[#0F0F0F]/45 py-4 text-center">Aucun message sauvegardé pour l'instant.</p>
            ) : (
              <div className="space-y-4 max-h-[400px] overflow-y-auto pr-1">
                {savedDMs.map((dm) => (
                  <div key={dm.id} className="p-4 border border-[#0F0F0F]/10 rounded-xl bg-[#FAF7F2]/30 hover:bg-white transition-all space-y-2 relative group">
                    <div className="flex justify-between items-start">
                      <div>
                        <h4 className="text-xs font-bold font-sans text-[#0F0F0F]">
                          {dm.prospectName}
                        </h4>
                        <p className="text-[10px] text-[#0F0F0F]/50 font-mono font-bold">
                          {dm.entreprise} — {dm.poste}
                        </p>
                      </div>
                      <div className="flex gap-2">
                        <button
                          onClick={() => handleCopy(dm.message)}
                          title="Copier"
                          className="p-1 px-1.5 hover:bg-gray-100 text-[#0F0F0F] rounded-lg border border-[#0F0F0F]/15 cursor-pointer bg-white"
                        >
                          <Copy size={10} />
                        </button>
                        <button
                          onClick={() => handleDeleteDM(dm.id)}
                          title="Supprimer"
                          className="p-1 px-1.5 hover:bg-gray-100 text-[#E8192C] rounded-lg border border-[#0F0F0F]/15 cursor-pointer bg-white"
                        >
                          <Trash2 size={10} />
                        </button>
                      </div>
                    </div>
                    <p className="text-xs text-[#0F0F0F]/85 leading-relaxed whitespace-pre-wrap select-text pr-4 bg-white p-3 border border-black/5 rounded-lg font-sans">
                      {dm.message}
                    </p>
                    <div className="text-[9px] font-bold font-mono text-[#0F0F0F]/40 text-right">
                      Enregistré le : {new Date(dm.createdAt).toLocaleDateString("fr-CH")}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

        </div>

      </div>

    </div>
  );
}
