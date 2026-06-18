import React from "react";
import { LayoutDashboard, MessageSquarePlus, Users, CalendarDays, LogOut, FileText } from "lucide-react";

interface SidebarProps {
  currentModule: string;
  setModule: (module: string) => void;
  userEmail: string;
  onLogout: () => void;
}

export default function Sidebar({ currentModule, setModule, userEmail, onLogout }: SidebarProps) {
  const menuItems = [
    { id: "dashboard", label: "Tableau de Bord", icon: LayoutDashboard },
    { id: "generator", label: "Générateur de DM", icon: MessageSquarePlus },
    { id: "prospects", label: "Base Prospects", icon: Users },
    { id: "plan", label: "Plan d'Action", icon: CalendarDays },
  ];

  return (
    <aside 
      id="leadr-sidebar" 
      className="flex w-full md:w-64 flex-col border-r border-[#0F0F0F]/10 bg-white p-8 h-auto md:h-screen sticky top-0 justify-between shrink-0"
    >
      {/* Upper Logo & Nav */}
      <div>
        {/* Brand Logo */}
        <div id="sidebar-logo" className="mb-12 pt-4">
          <h2 className="text-2xl font-bold tracking-tighter">
            <span>Lead</span><span className="text-[#E8192C]">r</span>
            <span className="block text-xs font-normal uppercase tracking-widest text-[#0F0F0F]/40 mt-1">
              Cockpit
            </span>
          </h2>
        </div>

        {/* Menu Items */}
        <nav id="sidebar-nav" className="flex flex-col space-y-6">
          {menuItems.map((item) => {
            const IconComponent = item.icon;
            const isActive = currentModule === item.id;
            return (
              <button
                key={item.id}
                id={`sidebar-link-${item.id}`}
                onClick={() => setModule(item.id)}
                className={`flex items-center space-x-3 text-xs uppercase tracking-wider font-bold transition-all duration-250 cursor-pointer text-left py-1 ${
                  isActive
                    ? "text-[#E8192C]"
                    : "text-[#0F0F0F]/60 hover:text-[#0F0F0F]"
                }`}
              >
                <div className={`h-1.5 w-1.5 rounded-full bg-[#E8192C] transition-all duration-200 ${isActive ? "opacity-100 scale-100" : "opacity-0 scale-0 w-0"}`} />
                <IconComponent size={14} className={isActive ? "text-[#E8192C]" : "text-[#0F0F0F]/40"} />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>
      </div>

      {/* User block */}
      <div id="sidebar-user" className="mt-auto pt-8">
        <div className="rounded-xl bg-[#0F0F0F] p-5 text-white">
          <p className="text-[10px] uppercase tracking-widest text-white/50 font-bold">Utilisateur</p>
          <p className="mt-1 text-sm font-bold truncate" title={userEmail}>
            {userEmail}
          </p>
          <button
            id="btn-sidebar-sign-out"
            onClick={onLogout}
            className="mt-4 w-full border border-white/20 py-2 text-[10px] uppercase tracking-wider hover:bg-white hover:text-black transition-colors duration-200 font-bold cursor-pointer"
          >
            Déconnexion
          </button>
        </div>
      </div>
    </aside>
  );
}
