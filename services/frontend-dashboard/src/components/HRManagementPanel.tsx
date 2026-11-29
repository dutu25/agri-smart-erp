'use client';
import React, { useState, useEffect } from 'react';
import { Users, RefreshCw, Loader2, Plus, Check, X, FileText } from 'lucide-react';

interface Employee {
  id: string;
  full_name: string;
  phone: string;
  id_card: string;
  bank_account: string;
  base_salary: string;
}

interface RequestItem {
  id: string;
  employee_id: string;
  type: 'SALARY_ADVANCE' | 'LEAVE';
  amount?: string;
  reason: string;
  status: 'PENDING' | 'APPROVED' | 'REJECTED';
}
export default function HRManagementPanel() {
  const [token, setToken] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'employees' | 'advances' | 'leaves'>('employees');
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [requests, setRequests] = useState<RequestItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selectedEmployeeId, setSelectedEmployeeId] = useState<string | null>(null);

  useEffect(() => {
    setToken(localStorage.getItem('token'));
  }, []);

  const fetchEmployees = async () => {
    const headers = { 'Authorization': `Bearer ${token || localStorage.getItem('token')}` };
    try {
      const res = await fetch('/api/hr/employees', { headers });
      if (res.ok) {
        const empData = await res.json();
        setEmployees(empData || []);
      }
    } catch (e: any) {
      console.error('Error fetching employees:', e);
    }
  };

  const fetchRequests = async () => {
    const headers = { 'Authorization': `Bearer ${token || localStorage.getItem('token')}` };
    const endpoint = activeTab === 'advances' ? '/api/hr/advances' : '/api/hr/leaves';
    try {
      const res = await fetch(endpoint, { headers });
      if (res.ok) {
        const data = await res.json();
        setRequests(data || []);
      }
    } catch (e) {
      console.error("Failed to fetch requests", e);
    }
  };

  useEffect(() => {
    fetchEmployees();
  }, [token]);

  useEffect(() => {
    if (activeTab === 'advances' || activeTab === 'leaves') {
      fetchRequests();
    }
  }, [activeTab]);

  const filteredRequests = selectedEmployeeId
    ? requests.filter(r => r.employee_id === selectedEmployeeId)
    : requests;

  const updateRequestStatus = async (id: string, status: 'APPROVED' | 'REJECTED') => {
    try {
      const endpoint = activeTab === 'advances'
        ? `/api/hr/advances/${id}/status`
        : `/api/hr/leaves/${id}/status`;

      await fetch(endpoint, {
        method: 'PUT',
        headers: {
          'Authorization': `Bearer ${token || localStorage.getItem('token')}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ status })
      });
      fetchRequests();
    } catch (e: any) {
      alert('Lỗi cập nhật: ' + e.message);
    }
  };

  const [showModal, setShowModal] = useState(false);
  const [newRequest, setNewRequest] = useState({ type: 'SALARY_ADVANCE', amount: '', reason: '', start_date: '', end_date: '' });

  const submitRequest = async () => {
    const endpoint = activeTab === 'advances' ? '/api/hr/advances' : '/api/hr/leaves';
    const body = activeTab === 'advances'
      ? { employee_id: employees[0]?.id, request_type: newRequest.type, amount: newRequest.amount, reason: newRequest.reason }
      : { employee_id: employees[0]?.id, start_date: newRequest.start_date, end_date: newRequest.end_date, reason: newRequest.reason };

    console.log('Submitting request:', body);

    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 
          'Authorization': `Bearer ${token || localStorage.getItem('token')}`, 
          'Content-Type': 'application/json',
          'ngrok-skip-browser-warning': 'true' 
        },
        body: JSON.stringify(body)
      });

      const text = await res.text();
      
      if (res.ok) {
        setShowModal(false);
        fetchRequests();
      } else {
        console.error('Failed to create request:', res.status, res.statusText, text);
        alert('Lỗi tạo yêu cầu: ' + (text || 'Unknown error'));
      }
    } catch (e: any) {
      console.error('Error submitting request:', e);
      alert('Có lỗi xảy ra khi kết nối tới máy chủ.');
    }
  };

  const handleLogout = () => {
    localStorage.removeItem('token');
    window.location.href = '/';
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 p-6">
      {/* Sidebar Placeholder or left content */}
      <div className="hidden lg:block"></div>

      {/* Main Content */}
      <div className="lg:col-span-1 space-y-6">
        <div className="flex justify-between items-center mb-6">
          <h1 className="text-2xl font-bold">Quản lý nhân sự</h1>
          <button 
            onClick={handleLogout}
            className="bg-red-50 text-red-600 px-4 py-2 rounded-xl text-sm font-bold hover:bg-red-100 transition"
          >
            Đăng xuất
          </button>
        </div>
        <div className="flex gap-4 border-b">
          {(['employees', 'advances', 'leaves'] as const).map(tab => (
            <button key={tab} onClick={() => setActiveTab(tab)} className={`pb-4 px-2 text-lg capitalize ${activeTab === tab ? 'border-b-2 border-indigo-600 font-bold' : ''}`}>
              {tab}
            </button>
          ))}
        </div>

        {activeTab === 'employees' && (
          <div className="bg-white p-6 rounded-xl shadow-sm border">
            <h2 className="text-xl font-bold mb-4">Danh sách nhân sự</h2>
            <div className="overflow-x-auto">
              <table className="w-full text-base">
                <thead>
                  <tr className="text-left text-slate-500 uppercase">
                    <th className="px-4 py-4">Họ tên</th>
                    <th className="px-4 py-4">SĐT</th>
                    <th className="px-4 py-4">CCCD</th>
                    <th className="px-4 py-4">Lương CB</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {employees.map(emp => (
                    <tr key={emp.id} className="hover:bg-slate-50">
                      <td className="px-4 py-4">{emp.full_name}</td>
                      <td className="px-4 py-4">{emp.phone}</td>
                      <td className="px-4 py-4">{emp.id_card}</td>
                      <td className="px-4 py-4">{emp.base_salary}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {(activeTab === 'advances' || activeTab === 'leaves') && (
          <div className="bg-white p-6 rounded-xl shadow-sm border">
            <div className="flex flex-col mb-4 gap-4">
              <h2 className="text-xl font-bold capitalize">{activeTab}</h2>
              <select
                onChange={(e) => setSelectedEmployeeId(e.target.value || null)}
                className="border p-3 rounded text-base"
              >
                <option value="">Tất cả nhân viên</option>
                {employees.map(e => <option key={e.id} value={e.id}>{e.full_name}</option>)}
              </select>
              <button onClick={() => setShowModal(true)} className="bg-indigo-600 text-white px-6 py-3 rounded-lg flex items-center justify-center gap-2 text-base font-semibold">
                <Plus className="w-6 h-6" /> Tạo mới
              </button>
            </div>
            <div className="space-y-4">
              {filteredRequests.map(req => {
                const employee = employees.find(e => e.id === req.employee_id);
                return (
                  <div key={req.id} className="flex items-center justify-between p-4 border rounded-lg">
                    <div>
                      <p className="font-semibold text-base">{employee?.full_name || 'Unknown'}</p>
                      <p className="text-sm text-slate-600">{req.reason}</p>
                      <p className="text-xs text-slate-500 mt-1">{req.status}</p>
                    </div>
                    <div className="flex gap-4">
                      <button onClick={() => updateRequestStatus(req.id, 'APPROVED')} className="text-green-600 p-3 hover:bg-green-50 rounded"><Check className="w-8 h-8" /></button>
                      <button onClick={() => updateRequestStatus(req.id, 'REJECTED')} className="text-red-600 p-3 hover:bg-red-50 rounded"><X className="w-8 h-8" /></button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* Sidebar Placeholder or right content */}
      <div className="hidden lg:block"></div>

      {showModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center">
          <div className="bg-white p-6 rounded-xl w-96 space-y-4">
            <h3 className="font-bold">Tạo yêu cầu mới</h3>
            {activeTab === 'advances' ? (
              <>
                <select onChange={e => setNewRequest({...newRequest, type: e.target.value})} className="w-full border p-2 rounded">
                  <option value="SALARY_ADVANCE">Tạm ứng lương</option>
                  <option value="MATERIAL_ADVANCE">Tạm ứng vật tư</option>
                </select>
                <input placeholder="Số tiền" onChange={e => setNewRequest({...newRequest, amount: e.target.value})} className="w-full border p-2 rounded" />
              </>
            ) : (
              <>
                <input type="date" onChange={e => setNewRequest({...newRequest, start_date: e.target.value})} className="w-full border p-2 rounded" />
                <input type="date" onChange={e => setNewRequest({...newRequest, end_date: e.target.value})} className="w-full border p-2 rounded" />
              </>
            )}
            <textarea placeholder="Lý do" onChange={e => setNewRequest({...newRequest, reason: e.target.value})} className="w-full border p-2 rounded" />
            <div className="flex justify-end gap-2">
              <button onClick={() => setShowModal(false)} className="px-4 py-2 border rounded">Hủy</button>
              <button onClick={submitRequest} className="px-4 py-2 bg-indigo-600 text-white rounded">Gửi</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
