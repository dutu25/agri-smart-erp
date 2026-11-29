'use client';
import React, { useState } from 'react';
import { LayoutDashboard, Users, TrendingUp, Fingerprint, Menu, X, ChevronRight } from 'lucide-react';
import CCCDFaceScanner from '../components/CCCDFaceScanner';
import MultiAgriErpPanel from '../components/MultiAgriErpPanel';
import HRManagementPanel from '../components/HRManagementPanel';
import FinanceDashboardApp from '../components/FinanceDashboardApp';
import SmartOperationsDashboard from '../components/SmartOperationsDashboard';

const navigation = [
  { name: 'Dashboard', href: '#', icon: LayoutDashboard },
  { name: 'Team', href: '#', icon: Users },
  { name: 'Projects', href: '#', icon: TrendingUp },
  { name: 'Calendar', href: '#', icon: Fingerprint },
];

export default function Home() {
  const [activeTab, setActiveTab] = useState('Dashboard');
  const [isSidebarOpen, setIsSidebarOpen] = useState(true);

  return (
    <main className="min-h-screen bg-slate-50 flex">
      {/* Sidebar */}
      <aside className={`${isSidebarOpen ? 'w-64' : 'w-20'} bg-white border-r border-slate-200 transition-all duration-300 flex flex-col`}>
        <div className="p-6 flex items-center justify-between">
            <h1 className={`font-bold bg-gradient-to-r from-indigo-600 to-teal-500 bg-clip-text text-transparent ${isSidebarOpen ? 'text-xl' : 'text-xs'}`}>
              {isSidebarOpen ? 'AgriSmart ERP' : 'A-ERP'}
            </h1>
          <button onClick={() => setIsSidebarOpen(!isSidebarOpen)} className="p-2 hover:bg-slate-100 rounded-lg text-slate-500">
            {isSidebarOpen ? <X size={20} /> : <Menu size={20} />}
          </button>
        </div>

        <nav className="flex-1 px-4 py-4 space-y-1">
          {navigation.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.name;
            return (
              <button
                key={item.name}
                onClick={() => setActiveTab(item.name)}
                className={`group flex items-center w-full px-3 py-3 text-sm font-medium rounded-xl transition-all ${
                  isActive 
                    ? 'bg-indigo-600 text-white shadow-md' 
                    : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                <Icon className={`h-5 w-5 ${isSidebarOpen ? 'mr-3' : ''}`} aria-hidden="true" />
                {isSidebarOpen && <span>{item.name}</span>}
              </button>
            );
          })}
        </nav>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col">
        <header className="bg-white border-b border-slate-200 h-16 flex items-center px-8">
          <h2 className="text-lg font-bold text-slate-800 capitalize">
            {activeTab}
          </h2>
        </header>

        <section className="p-8">
          <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-6 min-h-[70vh]">
            {activeTab === 'Dashboard' && <div className="space-y-6"><SmartOperationsDashboard /><MultiAgriErpPanel /></div>}
            {activeTab === 'Team' && <HRManagementPanel />}
            {activeTab === 'Projects' && <FinanceDashboardApp />}
            {activeTab === 'Calendar' && <CCCDFaceScanner />}
          </div>
        </section>
      </div>
    </main>
  );
}
