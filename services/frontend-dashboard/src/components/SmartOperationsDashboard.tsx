'use client';
import React from 'react';
import { Cpu, Video } from 'lucide-react';

export default function SmartOperationsDashboard() {
  return (
    <div className="bg-white p-6 rounded-xl shadow-sm border border-slate-100">
      <h2 className="text-lg font-bold text-slate-800 flex items-center gap-2">
        <Cpu className="w-5 h-5 text-purple-600" /> IoT Operations
      </h2>
      <div className="mt-4 bg-slate-900 h-48 rounded-lg flex items-center justify-center text-slate-400">
        <Video className="w-10 h-10" />
      </div>
    </div>
  );
}
