import React, { useState, useEffect } from "react";
import { onAuthStateChanged } from "firebase/auth";
import { auth, logoutUser } from "./firebase";
import AuthScreen from "./components/AuthScreen";
import Sidebar from "./components/Sidebar";
import DashboardModule from "./components/DashboardModule";
import GeneratorModule from "./components/GeneratorModule";
import ProspectsModule from "./components/ProspectsModule";
import PlanModule from "./components/PlanModule";
import { motion } from "motion/react";

export default function App() {
  const [user, setUser] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [currentModule, setCurrentModule] = useState<string>("dashboard");

  // State to handle transfer of prospect files to DM generation composer
  const [prefilledProspect, setPrefilledProspect] = useState<{
    prenom: string;
    nom: string;
    entreprise: string;
    poste: string;
    secteur: string;
    taille: string;
    details?: string;
  } | null>(null);

  // Synchronize Google Authentication session actively
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (firebaseUser) => {
      if (firebaseUser) {
        setUser(firebaseUser);
      } else {
        setUser(null);
      }
      setLoading(false);
    });
    return () => unsubscribe();
  }, []);

  const handleLogout = async () => {
    try {
      await logoutUser();
      setUser(null);
    } catch (err) {
      console.error("Logout Error:", err);
    }
  };

  // Prefill prospect to generate targeted DM message, triggering view change
  const handlePrefillForDM = (prospectPayload: typeof prefilledProspect) => {
    setPrefilledProspect(prospectPayload);
    setCurrentModule("generator");
  };

  if (loading) {
    return (
      <div id="landing-app-loading" className="flex flex-col items-center justify-center min-h-screen bg-[#FAF7F2] font-sans">
        <div className="w-10 h-10 rounded-full border-4 border-gray-200 border-t-[#E8192C] animate-spin mb-4"></div>
        <p className="text-xs uppercase font-mono tracking-widest text-[#0F0F0F] font-bold animate-pulse">
          Chargement de Leadr Cockpit...
        </p>
      </div>
    );
  }

  // Auth gate
  if (!user) {
    return (
      <AuthScreen onLoginSuccess={(u) => setUser(u)} />
    );
  }

  return (
    <div id="leadr-app-root" className="flex flex-col md:flex-row min-h-screen bg-[#FAF7F2] text-[#0F0F0F] font-sans selection:bg-red-100">
      
      {/* 1. Sidebar Nav */}
      <Sidebar 
        currentModule={currentModule} 
        setModule={setCurrentModule} 
        userEmail={user.email || "Utilisateur unique"} 
        onLogout={handleLogout}
      />

      {/* 2. Main content segment container */}
      <main id="leadr-app-container" className="flex-1 p-6 md:p-12 max-w-7xl mx-auto w-full overflow-y-auto">
        <motion.div
          key={currentModule}
          initial={{ opacity: 0, y: 15 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -15 }}
          transition={{ duration: 0.2, ease: "easeOut" }}
          className="h-full"
        >
          {currentModule === "dashboard" && (
            <DashboardModule userId={user.uid} />
          )}

          {currentModule === "generator" && (
            <GeneratorModule 
              userId={user.uid} 
              prefilledProspect={prefilledProspect}
              onClearPrefill={() => setPrefilledProspect(null)}
            />
          )}

          {currentModule === "prospects" && (
            <ProspectsModule 
              userId={user.uid} 
              onSendToGenerator={handlePrefillForDM}
            />
          )}

          {currentModule === "plan" && (
            <PlanModule userId={user.uid} />
          )}
        </motion.div>
      </main>

    </div>
  );
}
