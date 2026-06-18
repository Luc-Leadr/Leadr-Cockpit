import express from "express";
import path from "path";
import { createServer as createViteServer } from "vite";
import { GoogleGenAI, Type } from "@google/genai";
import dotenv from "dotenv";

dotenv.config();

const app = express();
const PORT = 3000;

app.use(express.json());

// Initialize server-side Gemini client
const getGeminiClient = () => {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    console.warn("GEMINI_API_KEY is not defined in environment variables.");
  }
  return new GoogleGenAI({
    apiKey: apiKey || "",
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      }
    }
  });
};

// ----------------------------------------------------
// API Endpoints
// ----------------------------------------------------

/**
 * 1. LinkedIn Message Generation API
 */
app.post("/api/generate-dm", async (req, res) => {
  try {
    const { prenom, nom, entreprise, poste, secteur, taille, source, details } = req.body;

    if (!prenom || !nom || !entreprise || !poste) {
      return res.status(400).json({ error: "Les champs Prénom, Nom, Entreprise et Poste sont obligatoires." });
    }

    const ai = getGeminiClient();
    const systemInstruction = `Tu es Luc Rohmer, fondateur de Leadr (leadr.ch), société franco-suisse de développement commercial. Leadr génère des clients suisses pour des PME françaises sans qu'elles aient à s'implanter en Suisse. Tu contactes des dirigeants de PME françaises pour leur proposer un premier échange de 20 minutes.

Rédige un DM LinkedIn de premier contact.

Règles strictes :
- 5 à 6 lignes maximum, jamais plus
- Vouvoiement obligatoire
- Accroche personnalisée et spécifique au profil (montre que tu as regardé leur profil)
- Pas de pitch commercial, juste une demande d'échange entre pairs
- Ton direct, humain, légèrement personnel, pas corporate
- Aucun emoji
- Pas de "J'espère que vous allez bien", pas de "Je me permets de vous contacter", pas de "Suite à votre profil"
- Terminer par une question simple et ouverte qui facilite la réponse
- Ne mentionner la Suisse que si c'est naturel et pertinent au profil
- Commencer directement par l'accroche, sans formule d'ouverture
- Pas de signature, pas de guillemets, pas d'explication
- Ne jamais utiliser de tiret cadratin

Génère uniquement le corps du message.`;

    const instructionsText = `Prospect :
Prénom : ${prenom}
Nom : ${nom}
Entreprise : ${entreprise}
Poste / Fonction : ${poste}
Secteur d'activité : ${secteur || 'Non défini'}
Taille de l'entreprise : ${taille || 'Non définie'}
Trouvé via : ${source || 'Non défini'}
Ce qui m'a attiré / Détails de personnalisation : ${details || 'Non défini'}`;

    const response = await ai.models.generateContent({
      model: "gemini-3.5-flash",
      contents: instructionsText,
      config: {
        systemInstruction: systemInstruction,
        temperature: 0.8,
      }
    });

    res.json({ text: response.text || "" });
  } catch (error: any) {
    console.error("Error generating DM:", error);
    res.status(500).json({ error: error?.message || "Erreur lors de la génération du message" });
  }
});

/**
 * 2. Action Plan Generation API (Custom Calendar tasks)
 */
app.post("/api/generate-plan", async (req, res) => {
  try {
    const { currentDay, counters, mandats, nonContactedPriorities } = req.body;

    const ai = getGeminiClient();
    const systemInstruction = `Tu es l'assistant de pilotage de Leadr, société franco-suisse de développement commercial dont la priorité absolue est de générer des rendez-vous commerciaux qualifiés sur le marché suisse pour des PME françaises. L'utilisateur travaille seul. Sa semaine suit un rythme thématisé : lundi pilotage, mardi contenu LinkedIn, mercredi prospection DM, jeudi téléphone et mandats, vendredi communauté et bilan.

À partir des données fournies, produis une marche à suivre concrète, priorisée et réaliste. Concentre-toi sur les actions qui génèrent des rendez-vous rapidement. Donne des actions précises et ordonnées, jamais des conseils vagues. Sois direct et opérationnel. N'utilise pas de tiret cadratin.`;

    const statsText = `Jour actuel : ${currentDay}
Compteurs hebdomadaires :
- Posts publiés : ${counters?.postsPublished || 0}/4
- DMs LinkedIn envoyés : ${counters?.dmsSent || 0}/15
- Appels sortants : ${counters?.callsMade || 0}/3
- Rendez-vous obtenus : ${counters?.meetingsObtained || 0}

Pipeline :
- DMs envoyés : ${counters?.pipelineDmsSent || 0}
- Réponses reçues : ${counters?.pipelineRepliesReceived || 0}
- Rendez-vous fixés : ${counters?.pipelineMeetingsSet || 0}

Mandats clients actifs en cours de suivi :
${(mandats || []).map((m: any) => `- ${m.name} (${m.status})`).join("\n")}

Statistiques Prospects :
- Nombre de prospects prioritaires et non contactés : ${nonContactedPriorities || 0}

Rédige un plan de route sur-mesure contenant 3 à 5 actions concrètes pour aujourd'hui.
Chaque action doit posséder un titre court, une explication opérationnelle, un niveau de priorité (Haute, Moyenne, Basse) et une durée estimée en minutes. Return JSON strictly.`;

    const response = await ai.models.generateContent({
      model: "gemini-3.5-flash",
      contents: statsText,
      config: {
        systemInstruction: systemInstruction,
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            actions: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  title: { type: Type.STRING },
                  description: { type: Type.STRING },
                  priority: { type: Type.STRING, description: "Doit être l'un des termes suivants : Haute, Moyenne, Basse" },
                  durationMinutes: { type: Type.INTEGER }
                },
                required: ["title", "description", "priority", "durationMinutes"]
              }
            }
          },
          required: ["actions"]
        }
      }
    });

    const outputText = response.text || "{}";
    res.json(JSON.parse(outputText));
  } catch (error: any) {
    console.error("Error generating Action Plan:", error);
    res.status(500).json({ error: error?.message || "Erreur lors de la génération de la marche à suivre" });
  }
});

/**
 * 3. Prospect Automated Qualification and Swiss Market Suitability API
 */
app.post("/api/analyze-prospect", async (req, res) => {
  try {
    const { nom, entreprise, poste, secteur, taille, chiffreAffaires, notes } = req.body;

    const ai = getGeminiClient();
    const systemInstruction = `Tu es l'analyste de marché de la société Leadr (leadr.ch). Ton rôle est d'évaluer la pertinence de prospection d'une PME française sur le marché suisse.
Nous évaluons les prospects sur 4 piliers de base :
1. Être une PME française ouverte à l'export.
2. Plus de 10 salariés.
3. Chiffre d'affaires entre 1 et 2 millions d'euros ou plus.
4. FILTRE D'EXPORTABILITÉ REQUIS :
  - SECTEURS EXCLUS (Non exportables car liés à des normes purement locales/techniques/médicales d'un pays ou relationnel de proximité) : Ressources Humaines (RH), formation, coaching, conformité réglementaire, juridique, fiscal, architecture, santé.
  - SECTEURS VIABLES (Exportables en Suisse par des ventes de haute valeur technique/B2B) : ingénierie spécialisée non normative, IT innovant, communication B2B, maintenance industrielle spécialisée, R&D externalisée, logistique franco-suisse.

Calcule un score sur 100 de priorité de ciblage commercial.
Donne également de façon courte le motif si exclu ou non prioritaire, l'angle d'approche commerciale suisse optimal s'il est viable, et la pertinence globale.`;

    const prospectText = `Fiche Prospect :
Nom complet : ${nom || 'Inconnu'}
Entreprise : ${entreprise || 'Inconnu'}
Poste de direction : ${poste || 'Poste non renseigné'}
Secteur d'activité : ${secteur || 'Non renseigné'}
Taille (salariés) : ${taille || 'Non renseignée'}
Chiffre d'affaires : ${chiffreAffaires || 'Non renseigné'}
Commentaire / Notes de contact : ${notes || 'Aucune note'}`;

    const response = await ai.models.generateContent({
      model: "gemini-3.5-flash",
      contents: prospectText,
      config: {
        systemInstruction: systemInstruction,
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            exportable: { type: Type.BOOLEAN },
            score: { type: Type.INTEGER, description: "Score de 0 à 100" },
            motifExclusion: { type: Type.STRING },
            potentialSwissMarket: { type: Type.STRING },
            angleApproche: { type: Type.STRING },
            priorite: { type: Type.STRING, description: "Haute, Moyenne, Basse" }
          },
          required: ["exportable", "score", "motifExclusion", "potentialSwissMarket", "angleApproche", "priorite"]
        }
      }
    });

    const outputText = response.text || "{}";
    res.json(JSON.parse(outputText));
  } catch (error: any) {
    console.error("Error analyzing prospect:", error);
    res.status(500).json({ error: error?.message || "Erreur lors de l'analyse du prospect" });
  }
});

// ----------------------------------------------------
// Frontend Asset Serving & Dev Mode Integration
// ----------------------------------------------------
async function startServer() {
  if (process.env.NODE_ENV !== "production") {
    // Mount Vite in development mode to support fast UI rendering
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    // Serve build artifacts in production mode
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Leadr Cockpit running securely on http://localhost:${PORT}`);
  });
}

startServer();
