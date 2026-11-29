import React, { useState, useEffect, useRef } from 'react';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer, Cell } from 'recharts';

export default function FinanceDashboardApp() {
  const [token, setToken] = useState<string | null>(null);
  const [chartData, setChartData] = useState<any[]>([]);
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 10;
  const [filterType, setFilterType] = useState<string>('ALL');
  const [uploadStatus, setUploadStatus] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [showCamera, setShowCamera] = useState(false);
  const [selectedReceipt, setSelectedReceipt] = useState<any>(null);
  const [selectedImage, setSelectedImage] = useState<string | null>(null);
  const [extractedInfo, setExtractedInfo] = useState<any>(null);
  
  const videoRef = useRef<HTMLVideoElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  
  useEffect(() => {
    setToken(localStorage.getItem('token'));
  }, []);

  const loadFinancialData = async () => {
    const t = localStorage.getItem('token');
    if (!t) {
      setError('Chưa đăng nhập');
      return;
    }
    try {
      const headers = { 'Authorization': 'Bearer ' + t };
      const res = await fetch('/api/finance/dashboard/summary', { headers });
      if (res.ok) {
        setChartData(await res.json() || []);
      }
    } catch (error) {
      console.error(error);
    }
  };

  useEffect(() => { loadFinancialData(); }, []);

  const viewDetails = (item: any) => {
    setSelectedReceipt(item);
  };

  useEffect(() => {
    if (showCamera) {
      navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" } })
        .then(stream => { if (videoRef.current) videoRef.current.srcObject = stream; })
        .catch(err => console.error("Error accessing camera:", err));
    }
  }, [showCamera]);

  const stopCamera = () => {
    const stream = videoRef.current?.srcObject as MediaStream;
    if (stream) {
      stream.getTracks().forEach(track => track.stop());
      videoRef.current!.srcObject = null;
    }
    setShowCamera(false);
  };

  const uploadToBackend = async (blob: Blob) => {
    setUploadStatus('⏳ Đang xử lý OCR...');
    const t = localStorage.getItem('token');
    if (!t) { setUploadStatus('❌ Chưa đăng nhập.'); return; }
    
    const formData = new FormData();
    formData.append('receipt', blob, 'receipt.jpg');
    
    const res = await fetch('/api/finance/receipts/upload', {
      method: 'POST',
      headers: { 'Authorization': 'Bearer ' + t },
      body: formData
    });
    const result = await res.json();
    if (res.ok) {
      setExtractedInfo({ ...result, finance_type: 'Chi' });
      setUploadStatus('✅ Đã nhận diện xong. Vui lòng cập nhật và xác nhận!');
    } else {
      setUploadStatus('❌ Lỗi xử lý.');
    }
  };

  const confirmAndUpload = async () => {
    if (!extractedInfo) return;
    const t = localStorage.getItem('token');
    if (!t) { setUploadStatus('❌ Chưa đăng nhập.'); return; }
    
    setUploadStatus('⏳ Đang lưu...');
    const res = await fetch('/api/finance/receipts/confirm', {
      method: 'POST',
      headers: { 'Authorization': 'Bearer ' + t, 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...extractedInfo, farm_id: '1' })
    });
    
    if (res.ok) {
      setUploadStatus('✅ Đã lưu thành công!');
      setSelectedImage(null); setExtractedInfo(null); loadFinancialData();
    } else {
      setUploadStatus('❌ Lỗi lưu.');
    }
  };

  const totalVon = chartData.filter(i => i.finance_type === 'Vốn').reduce((sum, i) => sum + (i.amount || 0), 0);
  const totalThu = chartData.filter(i => i.finance_type === 'Thu').reduce((sum, i) => sum + (i.amount || 0), 0);
  const totalChi = chartData.filter(i => i.finance_type === 'Chi').reduce((sum, i) => sum + (i.amount || 0), 0);
  const netBalance = totalVon + totalThu - totalChi;

  const chartSummaryData = [
    { name: 'Vốn', amount: totalVon, fill: '#8b5cf6' },
    { name: 'Thu', amount: totalThu, fill: '#10b981' },
    { name: 'Chi', amount: totalChi, fill: '#ef4444' },
  ];

  const filteredData = filterType === 'ALL' 
    ? chartData 
    : chartData.filter(i => i.finance_type === filterType);
  const paginatedData = filteredData.slice((currentPage - 1) * itemsPerPage, currentPage * itemsPerPage);
  const totalPages = Math.ceil(filteredData.length / itemsPerPage);

  const handleLogout = () => {
    localStorage.removeItem('token');
    window.location.href = '/';
  };

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <div>
          <h2 className="text-xl font-bold text-gray-800">Quản lý Tài chính Nông trại</h2>
          <p className="text-sm text-gray-500">Theo dõi dòng tiền: Vốn, Thu và Chi theo thời gian thực</p>
        </div>
        <button 
          onClick={handleLogout}
          className="bg-red-50 text-red-600 px-4 py-2 rounded-xl text-sm font-bold hover:bg-red-100 transition"
        >
          Đăng xuất
        </button>
      </div>
      <div className="bg-white p-6 rounded-2xl shadow-sm border space-y-4">
        <h3 className="text-lg font-bold text-gray-800">Biểu đồ tổng quan Tài chính</h3>
        <div className={`border p-4 rounded-xl ${netBalance >= 0 ? 'bg-blue-50 border-blue-200 text-blue-900' : 'bg-orange-50 border-orange-200 text-orange-900'}`}>
          <span className="text-xs font-semibold uppercase tracking-wider">Số dư ròng</span>
          <div className="text-2xl font-extrabold mt-1">{netBalance.toLocaleString()} VND</div>
        </div>
        {chartData.length > 0 ? (
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height={300}>
              <BarChart data={chartSummaryData} margin={{ top: 20, right: 30, left: 20, bottom: 5 }}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="name" />
                <YAxis />
                <Tooltip formatter={(value: any) => [Number(value).toLocaleString() + ' VND', 'Số tiền']} />
                <Legend />
                <Bar dataKey="amount" name="Số tiền (VND)" radius={[8, 8, 0, 0]}>
                  {chartSummaryData.map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={entry.fill} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        ) : (
          <div className="p-8 text-center text-gray-400">Chưa có dữ liệu.</div>
        )}
      </div>

      {chartData.length > 0 && (
        <div className="bg-white p-6 rounded-2xl shadow-sm border space-y-4">
          <div className="flex justify-between items-center">
            <h3 className="text-lg font-bold text-gray-800">Danh sách Giao dịch</h3>
            <div className="flex gap-2 bg-gray-100 p-1 rounded-xl">
              {['ALL', 'Vốn', 'Thu', 'Chi'].map((type) => (
                <button key={type} onClick={() => setFilterType(type)} className={`px-4 py-1.5 rounded-lg text-xs font-bold ${filterType === type ? 'bg-white text-indigo-600 shadow-sm' : 'text-gray-600'}`}>{type === 'ALL' ? 'Tất cả' : type}</button>
              ))}
            </div>
          </div>
          <table className="min-w-full divide-y divide-gray-200 mt-6" width="100%" border={0.1}>
            <thead className="bg-gray-50">
              <tr>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Đối tác</th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Số tiền (VND)</th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Loại</th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Thao tác</th>
              </tr>
            </thead>
            <tbody className="bg-white divide-y divide-gray-200">
              {paginatedData.map((item: any) => (
                <tr key={item.id} className="hover:bg-gray-50">
                  <td className="px-6 py-4 text-sm">{item.receiver_name || 'N/A'}</td>
                  <td className="px-6 py-4 text-sm font-bold">{item.amount?.toLocaleString()} </td>
                  <td className="px-6 py-4 whitespace-nowrap"><span className={`px-2 py-1 rounded-full text-xs font-bold ${item.finance_type === 'Vốn' ? 'bg-purple-100' : item.finance_type === 'Thu' ? 'bg-emerald-100' : 'bg-red-100'}`}>{item.finance_type || 'Chi'}</span></td>
                  <td className="px-6 py-4 text-sm text-blue-600 cursor-pointer" onClick={() => viewDetails(item)}>Xem</td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="flex items-center justify-between pt-4">
            <button disabled={currentPage === 1} onClick={() => setCurrentPage(prev => Math.max(prev - 1, 1))} className="px-4 py-2 border rounded-xl disabled:opacity-50">Trước</button>
            <span className="text-sm">Trang {currentPage} / {totalPages || 1}</span>
            <button disabled={currentPage >= totalPages} onClick={() => setCurrentPage(prev => Math.min(prev + 1, totalPages))} className="px-4 py-2 border rounded-xl disabled:opacity-50">Sau</button>
          </div>
        </div>
      )}
      
      {selectedReceipt && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
          <div className="bg-white p-6 rounded-2xl max-w-lg w-full space-y-4 max-h-[90vh] overflow-y-auto">
            <h3 className="text-lg font-bold">Chi tiết Giao dịch</h3>
            <p><strong>Loại:</strong> {selectedReceipt.finance_type}</p>
            <p><strong>Đối tác:</strong> {selectedReceipt.receiver_name}</p>
            <p><strong>Số tài khoản:</strong> {selectedReceipt.receiver_account || 'N/A'}</p>
            <p><strong>Số tiền:</strong> {selectedReceipt.amount?.toLocaleString()} VND</p>
            <p><strong>Nội dung:</strong> {selectedReceipt.content || 'N/A'}</p>
            {selectedReceipt.image_path ? (
              <div className="space-y-2">
                <strong>Hình ảnh hóa đơn:</strong>
                <img src={"/api/finance/local-media/" + selectedReceipt.image_path.replace("data/receipts/", "")} alt="Receipt" className="max-h-60 mx-auto rounded-xl border object-contain" width="50%" height="auto" />
              </div>
            ) : (
              <p className="text-sm text-gray-400 italic">Không có hình ảnh hóa đơn đính kèm.</p>
            )}
            <button onClick={() => setSelectedReceipt(null)} className="w-full bg-gray-200 py-2 rounded-xl font-medium">Đóng</button>
          </div>
        </div>
      )}



      <div className="bg-white p-6 rounded-2xl shadow-sm border space-y-4 mt-6">
        <div className="flex justify-between items-center ">
          <div className="flex gap-3">
            <button onClick={() => setShowCamera(true)} className="bg-indigo-600 hover:bg-indigo-700 text-white px-4 py-2 rounded-xl text-sm font-medium transition">📷 Chụp Hóa Đơn</button>
            <button onClick={() => fileInputRef.current?.click()} className="bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2 rounded-xl text-sm font-medium transition">📁 Tải từ thư viện</button>
            <input type="file" ref={fileInputRef} onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) {
                const reader = new FileReader();
                reader.onloadend = () => {
                  setSelectedImage(reader.result as string);
                  fetch(reader.result as string).then(r => r.blob()).then(uploadToBackend);
                };
                reader.readAsDataURL(file);
              }
            }} className="hidden" />
          </div>
        </div>
      </div>

      {selectedImage && (
        <div className="p-6 border rounded-2xl bg-white shadow-sm space-y-4">
          <h3 className="text-lg font-bold text-gray-800">Xác nhận thông tin</h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-start">
            <div className="flex items-center justify-center bg-gray-50 p-4 rounded-xl border">
              <img src={selectedImage} alt="Preview" className="max-h-96 w-full object-contain rounded-lg shadow-sm" width="50%" height="auto" />
            </div>
            <div>
              {extractedInfo ? (
                <div className="space-y-3">
                  <select value={extractedInfo.finance_type || 'Chi'} onChange={(e) => setExtractedInfo({...extractedInfo, finance_type: e.target.value})} className="w-full p-2.5 border rounded-xl font-medium bg-gray-50">
                    <option value="Vốn">🟣 Vốn</option>
                    <option value="Thu">🟢 Thu</option>
                    <option value="Chi">🔴 Chi</option>
                  </select>
                  <input value={extractedInfo.receiver_name || ''} onChange={(e) => setExtractedInfo({...extractedInfo, receiver_name: e.target.value})} className="w-full p-2.5 border rounded-xl" placeholder="Người nhận" />
                  <input value={extractedInfo.receiver_account || ''} onChange={(e) => setExtractedInfo({...extractedInfo, receiver_account: e.target.value})} className="w-full p-2.5 border rounded-xl" placeholder="Số tài khoản" />
                  <input type="number" value={extractedInfo.amount || 0} onChange={(e) => setExtractedInfo({...extractedInfo, amount: parseFloat(e.target.value)} )} className="w-full p-2.5 border rounded-xl font-bold text-emerald-600" placeholder="Số tiền" />
                  <input value={extractedInfo.content || ''} onChange={(e) => setExtractedInfo({...extractedInfo, content: e.target.value})} className="w-full p-2.5 border rounded-xl" placeholder="Nội dung" />
                  <div className="flex gap-3 pt-2">
                    <button onClick={() => setSelectedImage(null)} className="flex-1 bg-gray-100 py-3 rounded-xl font-medium">Hủy</button>
                    <button onClick={confirmAndUpload} className="flex-1 bg-green-600 text-white py-3 px-6 rounded-xl font-medium">Lưu</button>
                  </div>
                </div>
              ) : <div className="text-center py-12 text-gray-500">⏳ Đang phân tích hóa đơn...</div>}
            </div>
          </div>
        </div>
      )}
      {uploadStatus && <div className="p-4 bg-blue-50 text-blue-900 rounded-xl">{uploadStatus}</div>}

      {showCamera && (
        <div className="fixed inset-0 bg-black z-50 flex flex-col p-4">
          <video ref={videoRef} autoPlay playsInline muted className="flex-1 w-full rounded-xl object-cover" width="50%" height="auto" />
          <div className="flex gap-4 p-4">
            <button onClick={() => {
              const video = videoRef.current;
              const canvas = canvasRef.current;
              if (video && canvas) {
                canvas.width = video.videoWidth;
                canvas.height = video.videoHeight;
                canvas.getContext("2d")?.drawImage(video, 0, 0);
                canvas.toBlob((blob) => {
                  if (blob) {
                    setSelectedImage(URL.createObjectURL(blob));
                    uploadToBackend(blob);
                    stopCamera();
                  }
                }, "image/jpeg");
              }
            }} className="flex-1 bg-white text-black py-4 rounded-xl font-bold">Chụp</button>
            <button onClick={stopCamera} className="bg-red-500 text-white px-8 py-4 rounded-xl font-bold">Đóng</button>
          </div>
        </div>
      )}
      <canvas ref={canvasRef} className="hidden" />
    </div>
  );
}
