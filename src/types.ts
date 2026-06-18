export interface Mandat {
  name: string;
  status: "Actif" | "À relancer" | "En suivi";
}

export interface WeeklyStats {
  id: string; // "userId_weekId"
  userId: string;
  weekId: string; // YYYY-Www format
  postsChecklist: { [key: string]: boolean }; // e.g. { "Lundi": true, "Mardi": false, ... }
  dmsSent: number;
  callsMade: number;
  meetingsObtained: number;
  pipelineDmsSent: number;
  pipelineRepliesReceived: number;
  pipelineMeetingsSet: number;
  mandats: Mandat[];
  updatedAt: string;
}

export interface SavedDM {
  id: string;
  userId: string;
  prospectName: string;
  entreprise: string;
  poste: string;
  secteur?: string;
  message: string;
  createdAt: string;
}

export interface Prospect {
  id: string;
  userId: string;
  nom: string;
  entreprise: string;
  poste: string;
  secteur: string;
  taille: string;
  chiffreAffaires?: string;
  localisation?: string;
  notes?: string;
  qualificationScore?: number;
  exportable?: boolean;
  motifExclusion?: string;
  statut: "À contacter" | "En contact" | "Rendez-vous obtenu" | "Non prioritaire";
  analyseGemini?: {
    exportable: boolean;
    score: number;
    motifExclusion: string;
    potentialSwissMarket: string;
    angleApproche: string;
    priorite: "Haute" | "Moyenne" | "Basse";
  };
  createdAt: string;
}

export interface ActionStep {
  id: string;
  userId: string;
  title: string;
  description: string;
  priority: "Haute" | "Moyenne" | "Basse";
  durationMinutes: number;
  done: boolean;
  createdAt: string;
}
