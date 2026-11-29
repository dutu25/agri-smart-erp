'use client';
import React from 'react';
import { Layers, Fish, Feather, Disc } from 'lucide-react';

export default function MultiAgriErpPanel() {
  return (
    <div className="bg-white p-6 rounded-xl shadow-sm border border-slate-100">
      <h2 className="text-lg font-bold text-slate-800 flex items-center gap-2">
        <Layers className="w-5 h-5 text-emerald-600" /> Agri Multi-Farm
      </h2>
      <div className="mt-4 grid grid-cols-3 gap-2">
        <div className="p-3 bg-blue-50 rounded-lg text-center font-bold text-blue-700"><Fish className="mx-auto"/>Tôm</div>
        <div className="p-3 bg-orange-50 rounded-lg text-center font-bold text-orange-700"><Feather className="mx-auto"/>Gà</div>
        <div className="p-3 bg-pink-50 rounded-lg text-center font-bold text-pink-700"><Disc className="mx-auto"/>Heo</div>
      </div>
    </div>
  );
}
