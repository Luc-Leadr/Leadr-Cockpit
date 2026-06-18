import React, { useState } from "react";
import { loginWithGoogle } from "../firebase";
import { LogIn, ShieldAlert } from "lucide-react";

interface AuthScreenProps {
  onLoginSuccess: (user: any) => void;
}

export default function AuthScreen({ onLoginSuccess }: AuthScreenProps) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSignIn = async () => {
    setLoading(true);
    setError(null);
    try {
      const user = await loginWithGoogle();
      if (user) {
        onLoginSuccess(user);
      }
    } catch (err: any) {
      setError("La connexion a échoué. Veuillez réessayer.");
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#FAF7F2] font-sans p-6">
      <div 
        id="auth-form-card" 
        className="w-full max-w-md bg-white border border-[#0F0F0F]/10 rounded-2xl p-10 shadow-xl"
      >
        {/* Brand Header */}
        <div id="auth-brand" className="text-center mb-8">
          <h1 className="text-4xl font-bold tracking-tighter mb-1 uppercase text-[#0F0F0F]">
            Lead<span className="text-[#E8192C]">r</span>
          </h1>
          <p className="text-[10px] tracking-widest text-[#0F0F0F]/45 uppercase font-mono font-bold">
            Cockpit de Pilotage
          </p>
        </div>

        {/* Informational Context */}
        <div id="auth-info" className="mb-8 text-center text-sm text-gray-600 space-y-4">
          <p className="leading-relaxed font-semibold text-[#0F0F0F]">
            Espace d'administration réservé à la direction de <span className="text-[#E8192C]">Leadr</span>.
          </p>
          <p className="text-xs leading-relaxed text-[#0F0F0F]/70 bg-[#FAF7F2] p-5 border border-dashed border-[#0F0F0F]/15 rounded-xl font-medium">
            Structurez votre prospection, gérez vos bases de prospects qualifiés et planifiez vos rendez-vous stratégiques en un cockpit unifié.
          </p>
        </div>

        {/* Error Segment */}
        {error && (
          <div id="auth-error" className="mb-6 flex items-center gap-3 p-4 bg-red-50 text-xs text-[#E8192C] font-mono border-l-4 border-[#E8192C] rounded-r">
            <ShieldAlert size={16} className="shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {/* Auth Trigger */}
        <button
          id="btn-google-sign-in"
          onClick={handleSignIn}
          disabled={loading}
          className="w-full flex items-center justify-center gap-3 bg-[#0F0F0F] text-white py-3.5 px-5 rounded-xl font-bold text-xs uppercase tracking-widest hover:bg-[#E8192C] transition-all duration-250 disabled:opacity-50 cursor-pointer shadow-sm hover:scale-[1.01]"
        >
          {loading ? (
            <span className="flex items-center gap-2">
              <span className="w-4 h-4 rounded-full border-2 border-white border-t-transparent animate-spin"></span>
              Authentification...
            </span>
          ) : (
            <>
              <LogIn size={16} />
              Se connecter avec Google
            </>
          )}
        </button>

        {/* Footer info */}
        <div id="auth-footer" className="mt-8 pt-6 border-t border-[#0F0F0F]/10 text-center text-[10px] text-gray-400 font-mono tracking-widest uppercase font-bold">
          LEADR.CH © 2026 • SUISSE – FRANCE
        </div>
      </div>
    </div>
  );
}
