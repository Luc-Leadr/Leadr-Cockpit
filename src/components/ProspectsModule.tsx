import React, { useState, useEffect } from "react";
import { collection, query, where, onSnapshot, doc, setDoc, deleteDoc, writeBatch } from "firebase/firestore";
import * as XLSX from "xlsx";
import { db, handleFirestoreError, OperationType } from "../firebase";
import { Prospect } from "../types";
import { 
  Upload, 
  Trash2, 
  Sparkles, 
  Send, 
  Filter, 
  Search, 
  TrendingUp, 
  CheckCircle2, 
  AlertTriangle, 
  ListFilter,
  FileSpreadsheet,
  Cpu,
  RefreshCw
} from "lucide-react";

interface ProspectsModuleProps {
  userId: string;
  onSendToGenerator: (prospect: {
    prenom: string;
    nom: string;
    entreprise: string;
    poste: string;
    secteur: string;
    taille: string;
    details?: string;
  }) => void;
}

// Automatic scorer based on Leadr Swiss market qualification guidelines
function autoQualifyProspect(p: Partial<Prospect>): {
  score: number;
  exportable: boolean;
  motif: string;
  statut: "À contacter" | "En contact" | "Rendez-vous obtenu" | "Non prioritaire";
} {
  let score = 30; // base score
  let exportable = true;
  let motif = "Profil viable et éligible au ciblage commercial suisse.";
  let statut: "À contacter" | "Non prioritaire" = "À contacter";

  const sector = (p.secteur || "").toLowerCase();
  const notes = (p.notes || "").toLowerCase();
  const ca = (p.chiffreAffaires || "").toLowerCase();
  const size = (p.taille || "").toLowerCase();
  const loc = (p.localisation || "").toLowerCase();

  // 1. Sector exclusions check (Filtre d'exportabilité de Leadr)
  const excludedKeywords = [
    "rh", "ressources humaines", "formation", "coaching", "conformite", 
    "juridique", "fiscal", "architecture", "sante", "clinical", "clinique", 
    "medical", "legal", "compliance", "reglementaire"
  ];
  const isExcluded = excludedKeywords.some(kw => sector.includes(kw) || notes.includes(kw));

  if (isExcluded) {
    exportable = false;
    motif = "Secteur d'activité exclu (RH, formation, coaching, juridique ou santé non transposable en Suisse).";
    statut = "Non prioritaire";
    score = 15;
    return { score, exportable, motif, statut };
  }

  // 2. Viable industries check
  const viableKeywords = [
    "ingenierie", "it", "innovant", "communication", "b2b", "maintenance", 
    "r&d", "logistique", "technologique", "software", "logiciel", "industriel"
  ];
  const isViable = viableKeywords.some(kw => sector.includes(kw) || notes.includes(kw));
  if (isViable) {
    score += 25;
  }

  // 3. Employee Size qualification (> 10 employees)
  if (size.includes("10") || size.includes("50") || size.includes("200") || size.includes("500")) {
    score += 20;
  } else {
    // If explicit but small
    const numSize = parseInt(size.replace(/[^0-9]/g, ""), 10);
    if (!isNaN(numSize) && numSize < 10) {
      score -= 15;
      motif = "Taille d'entreprise insuffisante (< 10 salariés).";
    }
  }

  // 4. Turnover qualification (CA indicative ideal 1M-2M or positive statement)
  if (ca.includes("m") || ca.includes("million") || ca.includes("positive") || ca.includes("croissance")) {
    score += 25;
  } else {
    const numCa = parseFloat(ca.replace(/[^0-9.]/g, ""));
    if (!isNaN(numCa) && numCa >= 1) {
      score += 25;
    }
  }

  // 5. French SME location bias (française active)
  const isFrench = loc.includes("france") || loc.includes("fr") || loc.includes("paris") || loc.includes("lyon") || loc.trim() === "";
  if (isFrench) {
    score += 10;
  }

  // Bounds limit
  score = Math.max(10, Math.min(100, Math.round(score)));

  if (score < 50) {
    statut = "Non prioritaire";
    motif = "Potentiel d'export limité basé sur l'activité ou les dimensions financières.";
  }

  return { score, exportable, motif, statut };
}

export default function ProspectsModule({ userId, onSendToGenerator }: ProspectsModuleProps) {
  const [prospects, setProspects] = useState<Prospect[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [analyzingId, setAnalyzingId] = useState<string | null>(null);

  // Search & Filter state
  const [search, setSearch] = useState("");
  const [filterStatut, setFilterStatut] = useState<string>("Tous");
  const [filterExport, setFilterExport] = useState<string>("Tous");
  const [sortBy, setSortBy] = useState<string>("scoreDesc");

  // Load Prospects from Firestore
  useEffect(() => {
    if (!userId) return;
    const q = query(
      collection(db, "prospects"),
      where("userId", "==", userId)
    );

    const unsubscribe = onSnapshot(q, (snapshot) => {
      const list: Prospect[] = [];
      snapshot.forEach((doc) => {
        list.push({ id: doc.id, ...doc.data() } as Prospect);
      });
      setProspects(list);
      setLoading(false);
    }, (error) => {
      handleFirestoreError(error, OperationType.LIST, "prospects");
      setLoading(false);
    });

    return () => unsubscribe();
  }, [userId]);

  // Handle SheetJS XLSX / CSV Upload Ingestion
  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setUploading(true);
    const reader = new FileReader();
    reader.onload = async (event) => {
      try {
        const data = event.target?.result;
        const workbook = XLSX.read(data, { type: "binary" });
        const sheetName = workbook.SheetNames[0];
        const sheet = workbook.Sheets[sheetName];
        const rawJson: any[] = XLSX.utils.sheet_to_json(sheet);

        if (rawJson.length === 0) {
          alert("Fichier vide ou illisible.");
          setUploading(false);
          return;
        }

        const batch = writeBatch(db);
        let count = 0;

        rawJson.forEach((row: any) => {
          // Normalize spreadsheet column mappings dynamically (supports flexible headers)
          const nom = row.nom || row.Nom || row.contact || row.Contact || row.nom_complet || "Dirigeant Inconnu";
          const entreprise = row.entreprise || row.Entreprise || row.societe || row.Societe || row.compagnic || "Entreprise Inconnue";
          const poste = row.poste || row.Poste || row.fonction || row.Fonction || "Dirigeant";
          const secteur = row.secteur || row.Secteur || row.activite || "Non renseigné";
          const taille = String(row.taille || row.Taille || row.effectif || row.Effectifs || "Non renseignée");
          const chiffreAffaires = String(row.chiffre_affaires || row.CA || row.ca || row.Chiffre_affaires || "");
          const localisation = row.localisation || row.Localisation || row.ville || row.Ville || "";
          const notes = row.notes || row.Notes || row.commentaire || "";

          const prospectId = `pr_${Math.random().toString(36).substring(2, 11)}`;
          const docRef = doc(db, "prospects", prospectId);

          // Generate qualification automated parameters locally
          const qualif = autoQualifyProspect({ secteur, taille, chiffreAffaires, localisation, notes });

          const newProspect: Prospect = {
            id: prospectId,
            userId,
            nom,
            entreprise,
            poste,
            secteur,
            taille,
            chiffreAffaires,
            localisation,
            notes,
            qualificationScore: qualif.score,
            exportable: qualif.exportable,
            motifExclusion: qualif.exportable ? "" : qualif.motif,
            statut: qualif.statut,
            createdAt: new Date().toISOString()
          };

          batch.set(docRef, newProspect);
          count++;
        });

        await batch.commit();
        alert(`Importation réussie : ${count} prospects qualifiés et stockés dans Cockpit.`);
      } catch (error) {
        console.error("Error batching sheets:", error);
        alert("Erreur d'importation. Veuillez vérifier que les colonnes soient propres.");
      } finally {
        setUploading(false);
        // Reset file input target
        e.target.value = "";
      }
    };
    reader.readAsBinaryString(file);
  };

  // Trigger Gemini Prospect analysis report
  const handleAnalyzeProspect = async (prospect: Prospect) => {
    setAnalyzingId(prospect.id);
    try {
      const response = await fetch("/api/analyze-prospect", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          nom: prospect.nom,
          entreprise: prospect.entreprise,
          poste: prospect.poste,
          secteur: prospect.secteur,
          taille: prospect.taille,
          chiffreAffaires: prospect.chiffreAffaires,
          notes: prospect.notes
        })
      });

      if (!response.ok) {
        throw new Error("L'API d'analyse a échoué.");
      }

      const resData = await response.json();
      
      // Save output back to Firestore doc 
      const docRef = doc(db, "prospects", prospect.id);
      const updatedData: Partial<Prospect> = {
        qualificationScore: resData.score ?? prospect.qualificationScore,
        exportable: resData.exportable ?? prospect.exportable,
        motifExclusion: resData.motifExclusion || "",
        statut: resData.exportable ? "À contacter" : "Non prioritaire",
        analyseGemini: resData
      };

      await setDoc(docRef, { ...prospect, ...updatedData });
      alert(`Analyse d'éligibilité terminée pour ${prospect.entreprise}.`);
    } catch (err: any) {
      alert("Une erreur technique s'est produite lors de l'appel d'analyse.");
      console.error(err);
    } finally {
      setAnalyzingId(null);
    }
  };

  // Modify prospect status manually in dashboard table
  const handleUpdateStatus = async (prospect: Prospect, nextStatus: Prospect["statut"]) => {
    try {
      const docRef = doc(db, "prospects", prospect.id);
      await setDoc(docRef, { ...prospect, statut: nextStatus });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `prospects/${prospect.id}`);
    }
  };

  // Remove single prospect
  const handleDeleteProspect = async (id: string) => {
    const doubleCheck = window.confirm("Confirmez-vous la suppression définitive du prospect de votre base ?");
    if (!doubleCheck) return;
    try {
      await deleteDoc(doc(db, "prospects", id));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `prospects/${id}`);
    }
  };

  // Clean wipe db prospects (Purge complète)
  const handleClearDatabase = async () => {
    const doubleCheck = window.confirm("⚠️ ACTION IRRÉVERSIBLE\n\nConfirmez-vous la purge totale et définitive de votre base de prospects de votre Cockpit ? All credentials, listings and reports will be deleted.");
    if (!doubleCheck) return;
    
    setLoading(true);
    try {
      const batch = writeBatch(db);
      prospects.forEach((p) => {
        batch.delete(doc(db, "prospects", p.id));
      });
      await batch.commit();
      alert("Base de prospects purgée avec succès.");
    } catch (error) {
      console.error(error);
      alert("Une erreur s'est produite lors de la purge.");
    } finally {
      setLoading(false);
    }
  };

  // Compute stats metrics
  const totalCount = prospects.length;
  const priorityCount = prospects.filter(p => p.statut === "À contacter" && p.exportable).length;
  const excludedCount = prospects.filter(p => p.statut === "Non prioritaire" || !p.exportable).length;

  // Industries stats
  const industryStats: { [key: string]: number } = {};
  prospects.forEach((p) => {
    const sec = p.secteur || "Non défini";
    industryStats[sec] = (industryStats[sec] || 0) + 1;
  });
  const topIndustries = Object.entries(industryStats)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3);

  // Filter & search implementation
  const filteredProspects = prospects.filter((p) => {
    const matchSearch = 
      p.nom.toLowerCase().includes(search.toLowerCase()) || 
      p.entreprise.toLowerCase().includes(search.toLowerCase()) ||
      p.secteur.toLowerCase().includes(search.toLowerCase()) ||
      (p.poste || "").toLowerCase().includes(search.toLowerCase());

    const matchStatut = filterStatut === "Tous" ? true : p.statut === filterStatut;
    const matchExport = filterExport === "Tous" ? true : 
                        filterExport === "Exportable" ? p.exportable === true : p.exportable === false;

    return matchSearch && matchStatut && matchExport;
  });

  // Sorting
  filteredProspects.sort((a, b) => {
    if (sortBy === "scoreDesc") {
      return (b.qualificationScore || 0) - (a.qualificationScore || 0);
    }
    if (sortBy === "scoreAsc") {
      return (a.qualificationScore || 0) - (b.qualificationScore || 0);
    }
    if (sortBy === "companyAsc") {
      return a.entreprise.localeCompare(b.entreprise);
    }
    if (sortBy === "dateDesc") {
      return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    }
    return 0;
  });

  return (
    <div id="module-prospects" className="space-y-8 animate-fade-in font-sans pb-12">
      
      {/* Title */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 border-b border-[#0F0F0F]/10 pb-6 mb-4">
        <div>
          <span className="text-[10px] uppercase tracking-widest font-mono font-bold text-gray-500">MODULE 03</span>
          <h1 className="text-4xl font-bold text-[#0F0F0F] tracking-tighter uppercase mt-1">
            Base de Prospects Qualifiés
          </h1>
        </div>
        <div className="flex gap-2">
          {totalCount > 0 && (
            <button
              onClick={handleClearDatabase}
              className="px-4 py-2 text-[10px] md:text-xs font-bold uppercase tracking-widest border border-[#E8192C] text-[#E8192C] hover:bg-[#E8192C] hover:text-white transition-colors rounded-xl cursor-pointer"
            >
              Purger la Base
            </button>
          )}

          {/* Hidden default file uploader wrapper */}
          <label className="flex items-center gap-2 px-4 py-2.5 bg-[#0F0F0F] text-white hover:bg-[#E8192C] transition-colors text-[10px] md:text-xs font-bold uppercase tracking-widest rounded-xl cursor-pointer shadow-sm hover:scale-[1.01]">
            <Upload size={12} />
            {uploading ? "Ingestion Excel..." : "Importer un fichier (XLSX, CSV)"}
            <input
              type="file"
              accept=".xlsx, .xls, .csv"
              onChange={handleFileUpload}
              disabled={uploading}
              className="hidden"
            />
          </label>
        </div>
      </div>

      {/* Synthesis Metric Blocks */}
      <div id="prospects-stats-grid" className="grid grid-cols-1 md:grid-cols-3 gap-6">
        
        {/* Card 1: Total Prospects */}
        <div className="bg-white p-6 border border-[#0F0F0F]/10 rounded-2xl shadow-sm">
          <span className="text-[10px] font-bold uppercase tracking-widest text-[#0F0F0F]/45">Prospects Répertoriés</span>
          <p className="text-4xl font-black text-[#0F0F0F] mt-2 tracking-tight">{totalCount}</p>
          <p className="text-xs text-[#0F0F0F]/50 mt-2 font-medium">Imports de fichiers Excel/CSV agrégés.</p>
        </div>

        {/* Card 2: Priority status */}
        <div className="bg-[#FAF7F2] p-6 border-l-4 border-emerald-500 border border-[#0F0F0F]/10 rounded-2xl shadow-sm">
          <span className="text-[10px] font-bold uppercase tracking-widest text-emerald-800">Cibles Prioritaires 🇨🇭</span>
          <p className="text-4xl font-black text-emerald-700 mt-2 tracking-tight">{priorityCount}</p>
          <p className="text-xs text-emerald-800/70 mt-2 font-medium">Exportables, effectifs &gt; 10 et viabilité financière positive.</p>
        </div>

        {/* Card 3: Sector coverage */}
        <div className="bg-white p-6 border border-[#0F0F0F]/10 rounded-2xl shadow-sm">
          <span className="text-[10px] font-bold uppercase tracking-widest text-[#0F0F0F]/45">Principaux Secteurs</span>
          <div className="mt-3 space-y-1">
            {topIndustries.length > 0 ? topIndustries.map(([ind, val]) => (
              <div key={ind} className="flex justify-between text-xs text-[#0F0F0F] py-0.5">
                <span className="truncate max-w-[200px] font-semibold">{ind}</span>
                <span className="font-mono text-gray-500 font-bold">{val} cibles</span>
              </div>
            )) : (
              <p className="text-xs italic text-gray-400 pt-1">Aucun secteur disponible.</p>
            )}
          </div>
        </div>

      </div>

      {/* Data tables filter, search & listings */}
      <div className="bg-white border border-[#0F0F0F]/10 rounded-2xl shadow-sm overflow-hidden hover:border-[#0F0F0F]/15 transition-all duration-205">
        
        {/* Dynamic Filters Bar */}
        <div className="p-4 bg-gray-50/50 border-b border-[#0F0F0F]/5 flex flex-col md:flex-row gap-4 justify-between items-center">
          
          {/* Search box */}
          <div className="relative w-full md:w-80">
            <Search size={14} className="absolute left-3.5 top-3.5 text-[#0F0F0F]/45" />
            <input
              type="text"
              placeholder="Rechercher prospect, entreprise, secteur..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full border border-[#0F0F0F]/10 font-sans p-2.5 pl-10 text-xs rounded-xl bg-white focus:outline-none focus:border-[#E8192C] text-[#0F0F0F]"
            />
          </div>

          {/* Filters dropdowns */}
          <div className="flex flex-wrap gap-2 w-full md:w-auto">
            {/* Status filter */}
            <select
              value={filterStatut}
              onChange={(e) => setFilterStatut(e.target.value)}
              className="border border-[#0F0F0F]/10 p-2 text-xs font-bold uppercase rounded-xl bg-white focus:outline-none text-[#0F0F0F]"
            >
              <option value="Tous">Tous les statuts</option>
              <option value="À contacter">À contacter</option>
              <option value="En contact">En contact</option>
              <option value="Rendez-vous obtenu">Rendez-vous obtenu</option>
              <option value="Non prioritaire">Non prioritaire</option>
            </select>

            {/* Export suitability filter */}
            <select
              value={filterExport}
              onChange={(e) => setFilterExport(e.target.value)}
              className="border border-[#0F0F0F]/10 p-2 text-xs font-bold uppercase rounded-xl bg-white focus:outline-none text-[#0F0F0F]"
            >
              <option value="Tous">Éligibilité Suisse (Tous)</option>
              <option value="Exportable">Secteur Exportable</option>
              <option value="Exclu">Secteur Exclu / Non éligible</option>
            </select>

            {/* Sorting select */}
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value)}
              className="border border-[#0F0F0F]/10 p-2 text-xs font-bold uppercase rounded-xl bg-white focus:outline-none text-[#0F0F0F]"
            >
              <option value="scoreDesc">Score Décroissant</option>
              <option value="scoreAsc">Score Croissant</option>
              <option value="companyAsc">Entreprise (A-Z)</option>
              <option value="dateDesc">Ajouté Récemment</option>
            </select>
          </div>

        </div>

        {/* Prospects List Table */}
        {loading ? (
          <div className="p-12 text-center text-xs font-mono font-bold text-gray-550/40">Chargement de l'index...</div>
        ) : filteredProspects.length === 0 ? (
          <div className="p-12 text-center text-xs italic text-gray-400 font-medium">
            Aucun prospect ne correspond aux critères actifs de recherche.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#0F0F0F]/10 text-[#0F0F0F]/45 font-mono uppercase bg-gray-50/50">
                  <th className="p-4 py-3 font-bold tracking-wider">Entreprise & Ville</th>
                  <th className="p-4 py-3 font-bold tracking-wider">Dirigeant / Poste</th>
                  <th className="p-4 py-3 font-bold tracking-wider">Secteur & Taille</th>
                  <th className="p-4 py-3 font-bold tracking-wider text-center">Score Qualif</th>
                  <th className="p-4 py-3 font-bold tracking-wider">Statut Actuel</th>
                  <th className="p-4 py-3 font-bold tracking-wider text-right">Analyse Gemini / Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#0F0F0F]/5 font-sans">
                {filteredProspects.map((p) => {
                  const isExcludedSecteur = !p.exportable;
                  return (
                    <tr key={p.id} className="hover:bg-[#FAF7F2]/50 transition-colors group">
                      
                      {/* Entreprise details */}
                      <td className="p-4 py-4">
                        <div className="font-extrabold text-[#0F0F0F] text-sm leading-tight">{p.entreprise}</div>
                        <div className="text-[10px] text-[#0F0F0F]/45 font-mono font-bold uppercase tracking-wide mt-0.5">
                          {p.localisation || "France"}
                        </div>
                      </td>

                      {/* Contact person */}
                      <td className="p-4 py-4">
                        <div className="text-[#0F0F0F] font-bold text-sm leading-tight">{p.nom}</div>
                        <div className="text-xs text-gray-500 font-medium">{p.poste}</div>
                      </td>

                      {/* Sector and size */}
                      <td className="p-4 py-4">
                        <div className="text-gray-700 max-w-[200px] truncate font-medium" title={p.secteur}>{p.secteur}</div>
                        <div className="text-[10px] font-mono text-gray-400 font-bold mt-0.5">Taille : {p.taille || "N/A"}</div>
                      </td>

                      {/* Score metrics */}
                      <td className="p-4 py-4 text-center">
                        <div className={`inline-block font-mono font-bold text-sm px-2.5 py-1 rounded-lg border ${
                          isExcludedSecteur
                            ? "bg-red-50 text-[#E8192C] border-red-200"
                            : (p.qualificationScore || 0) >= 70
                            ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                            : "bg-amber-50 text-amber-700 border-amber-200"
                        }`}>
                          {p.qualificationScore ?? 0}/100
                        </div>
                        {isExcludedSecteur && (
                          <div className="text-[9px] text-[#E8192C] font-mono mt-1 text-center font-bold uppercase tracking-widest">Exclu</div>
                        )}
                      </td>

                      {/* Status select editor */}
                      <td className="p-4 py-4">
                        <select
                          value={p.statut}
                          onChange={(e) => handleUpdateStatus(p, e.target.value as any)}
                          className={`text-xs font-sans font-bold py-1.5 px-3 border rounded-xl focus:outline-none cursor-pointer ${
                            p.statut === "À contacter"
                              ? "text-emerald-75 border-emerald-300 bg-emerald-50/40"
                              : p.statut === "En contact"
                              ? "text-blue-75 border-blue-300 bg-blue-50/40"
                              : p.statut === "Rendez-vous obtenu"
                              ? "text-purple-75 border-purple-300 bg-purple-50/40 font-black"
                              : "text-gray-500 border-gray-200 bg-gray-50"
                          }`}
                        >
                          <option value="À contacter">À contacter</option>
                          <option value="En contact">En contact</option>
                          <option value="Rendez-vous obtenu">Rendez-vous obtenu</option>
                          <option value="Non prioritaire">Non prioritaire</option>
                        </select>
                      </td>

                      {/* AI Audit reports, Prefill sending and deletion */}
                      <td className="p-4 py-4 text-right">
                        <div className="flex items-center justify-end gap-2 px-1">
                          
                          {/* Sending prefill to Generator */}
                          {p.exportable && (
                            <button
                              onClick={() => onSendToGenerator({
                                prenom: p.nom.split(" ")[0] || "Candidat",
                                nom: p.nom.split(" ").slice(1).join(" ") || "Prospect",
                                entreprise: p.entreprise,
                                poste: p.poste,
                                secteur: p.secteur,
                                taille: p.taille,
                                details: p.analyseGemini?.angleApproche || p.notes || "Votre profil expert sur le marché..."
                              })}
                              title="Envoyer vers le générateur de DM"
                              className="px-3 py-1.5 border border-[#0F0F0F] text-[#0F0F0F] hover:bg-[#E8192C] hover:border-[#E8192C] hover:text-white transition-all text-[10px] font-bold uppercase tracking-widest rounded-xl inline-flex items-center gap-1.5 cursor-pointer shadow-sm hover:scale-[1.02]"
                            >
                              <span>Contacter</span>
                              <Send size={10} />
                            </button>
                          )}

                          {/* Gemini analysis trigger */}
                          <button
                            onClick={() => handleAnalyzeProspect(p)}
                            disabled={analyzingId === p.id}
                            className={`p-1.5 border rounded-xl cursor-pointer transition-all flex items-center justify-center gap-1 ${
                              p.analyseGemini 
                                ? "bg-purple-50 text-purple-700 border-purple-200 hover:bg-purple-100" 
                                : "text-[#0F0F0F]/60 hover:text-[#E8192C] border-[#0F0F0F]/15 hover:border-[#E8192C] bg-white"
                            } h-8 w-8 hover:scale-105`}
                            title={p.analyseGemini ? "Réanalyser avec Gemini" : "Lancer l'analyse d'éligibilité Gemini"}
                          >
                            {analyzingId === p.id ? (
                              <RefreshCw size={12} className="animate-spin text-purple-700" />
                            ) : (
                              <Cpu size={12} />
                            )}
                          </button>

                          {/* Trash button */}
                          <button
                            onClick={() => handleDeleteProspect(p.id)}
                            className="p-1.5 h-8 w-8 rounded-xl border border-[#0F0F0F]/15 text-gray-400 hover:text-[#E8192C] hover:border-[#E8192C] hover:bg-red-50 flex items-center justify-center transition-all cursor-pointer hover:scale-105"
                            title="Supprimer ce prospect"
                          >
                            <Trash2 size={12} />
                          </button>

                        </div>

                        {/* Expandable Gemini output box if cached */}
                        {p.analyseGemini && (
                          <div className="mt-3 text-left bg-purple-50/50 border border-purple-100 p-4 rounded-xl space-y-1.5 text-xs leading-relaxed select-text font-sans selection:bg-purple-200">
                            <div className="font-bold text-purple-950 font-sans uppercase tracking-widest text-[9px] flex items-center gap-1.5">
                              <Sparkles size={10} className="text-purple-600" />
                              Rapport d'éligibilité Gemini 🇨🇭
                            </div>
                            <div className="text-gray-700 font-semibold font-sans">
                              {p.analyseGemini.potentialSwissMarket}
                            </div>
                            {p.analyseGemini.angleApproche && (
                              <div className="font-sans text-gray-600 border-t border-purple-100 pt-1.5">
                                <span className="font-bold text-purple-900">Angle suggéré :</span> {p.analyseGemini.angleApproche}
                              </div>
                            )}
                            {p.motifExclusion && (
                              <div className="text-[10px] font-sans text-[#E8192C] font-semibold">
                                🚨 Alerte : {p.motifExclusion}
                              </div>
                            )}
                          </div>
                        )}

                        {/* Motif exclusion if excluded locally */}
                        {!p.analyseGemini && p.motifExclusion && (
                          <div className="mt-2 text-left bg-red-5/40 text-[10px] text-[#E8192C] p-3 border border-red-200/50 rounded-xl leading-relaxed flex items-start gap-1.5 font-sans">
                            <AlertTriangle size={12} className="shrink-0 pt-0.5" />
                            <span>{p.motifExclusion}</span>
                          </div>
                        )}
                        
                      </td>

                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

    </div>
  );
}
