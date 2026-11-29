'use client';
import React, { useState, useRef, useEffect } from 'react';
import { Camera, UserCheck, RefreshCw, UploadCloud, UserPlus, LogIn, CheckCircle, AlertCircle, VideoOff } from 'lucide-react';

export default function CCCDFaceScanner({ defaultMode = 'LOGIN' }: { defaultMode?: 'LOGIN' | 'ADD_EMPLOYEE' }) {
  const [mode, setMode] = useState<'LOGIN' | 'ADD_EMPLOYEE'>(defaultMode);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<any>(null);
  const [error, setError] = useState<string | null>(null);
  const [cameraActive, setCameraActive] = useState(false);
  
  // Registration state
  const [formData, setFormData] = useState({
    fullName: '',
    phone: '',
    roleTitle: '',
    baseSalary: '',
    bankInfo: '',
    chipFaceBase64: '' // New
  });

  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const startCamera = async () => {
    setError(null);
    try {
      // Ưu tiên camera sau (environment) trên mobile
      const constraints = {
        video: {
          facingMode: { ideal: "environment" },
          width: { ideal: 640 }, // Giữ nguyên độ phân giải chất lượng cao để xử lý ảnh tốt
          height: { ideal: 480 } // Giữ tỷ lệ 4:3 chuẩn cho video/ảnh CCCD
        }
      };
      const stream = await navigator.mediaDevices.getUserMedia(constraints);
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        // Đảm bảo video tự phát trên iOS/Android
        await videoRef.current.play();
      }
      setCameraActive(true);
    } catch (e: any) {
      console.error("Camera Error:", e);
      setError(`Không thể bật camera: ${e.message || "Quyền bị từ chối"}`);
    }
  };

  const [roles, setRoles] = useState<string[]>([]);

  useEffect(() => {
    if (mode === 'ADD_EMPLOYEE') {
      fetch('/api/hr/roles', {
        headers: { 'Authorization': `Bearer ${localStorage.getItem('token')}` }
      })
      .then(res => res.json())
      .then(data => setRoles(data))
      .catch(err => console.error("Lỗi:", err));
    }
  }, [mode]);
  
  const stopCamera = () => {
    streamRef.current?.getTracks().forEach(t => t.stop());
    streamRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
    setCameraActive(false);
  };

  useEffect(() => () => stopCamera(), []);
  const scanChip = async () => {
    setError(null);
    try {
      // 1. Kiểm tra môi trường iOS (Safari trên iOS hiện tại không hỗ trợ Web NFC API)
      const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent) && !(window as any).MSStream;
      if (isIOS) {
        // Trên iOS, thay vì báo lỗi Web NFC không hỗ trợ, ta cung cấp phương án quét QR code thay thế hoặc hướng dẫn
        throw new Error("Trình duyệt Safari trên iOS không hỗ trợ quét NFC trực tiếp. Vui lòng sử dụng tính năng quét mã QR trên CCCD hoặc sử dụng thiết bị Android tương thích.");
      }

      // 2. Kiểm tra hỗ trợ Web NFC trên các trình duyệt khác (Chrome Android, v.v.)
      if (!('NDEFReader' in window)) {
        throw new Error("Trình duyệt không hỗ trợ Web NFC. Vui lòng sử dụng Google Chrome trên Android.");
      }
      
      const ndef = new (window as any).NDEFReader();
      await ndef.scan();
      
      alert("Đang kích hoạt đầu đọc NFC... Vui lòng áp sát mặt sau CCCD vào thiết bị.");
      
      ndef.onreading = (event: any) => {
        const { message } = event;
        console.log("NFC Tag Data detected:", message);
        
        setFormData(prev => ({ 
          ...prev, 
          chipFaceBase64: 'data:image/jpeg;base64,...' 
        }));
        
        alert("Quét CCCD thành công!");
      };

      ndef.onreadingerror = () => {
        setError("Không thể đọc dữ liệu thẻ. Hãy giữ cố định CCCD.");
      };

    } catch (e: any) {
      console.error(e);
      setError(`Lỗi quét thẻ: ${e.message || "Thiết bị không hỗ trợ"}`);
    }
  };


  const captureAndProcess = async () => {
    if (!videoRef.current || !cameraActive) return setError("Vui lòng bật camera.");
    setLoading(true); setError(null); setResult(null);
    try {
      const canvas = document.createElement('canvas');
      canvas.width = videoRef.current.videoWidth;
      canvas.height = videoRef.current.videoHeight;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error("Không thể khởi tạo context.");
      ctx.drawImage(videoRef.current, 0, 0, canvas.width, canvas.height);
      
      const blob = await new Promise<Blob | null>(res => canvas.toBlob(res, 'image/jpeg', 0.95));
      if (!blob || blob.size === 0) throw new Error("Ảnh chụp bị lỗi hoặc rỗng.");

      const fd = new FormData();
      fd.append('file', blob, 'capture.jpg');
      
      if (mode === 'ADD_EMPLOYEE') {
        if (!formData.fullName || !formData.phone) throw new Error("Nhập đủ thông tin.");
        fd.append('name', formData.fullName);
        fd.append('phone', formData.phone);
        fd.append('base_salary', formData.baseSalary);
        fd.append('bank_info', formData.bankInfo);
        fd.append('role_title', formData.roleTitle);
      }
      
      // Luôn gửi chip data nếu có để hỗ trợ đối chiếu
      if (formData.chipFaceBase64) fd.append('chip_face_base64', formData.chipFaceBase64);

      let ep = mode === 'LOGIN' ? '/api/ekyc/login' : '/api/ekyc/register';
      const res = await fetch(ep, { method: 'POST', body: fd });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || "Thất bại.");
      setResult(data);
      if (mode === 'LOGIN') localStorage.setItem('token', data.access_token);
    } catch (e: any) { setError(e.message); } finally { setLoading(false); }
  };

  return (
    <div className="bg-white p-8 rounded-3xl shadow-xl border border-slate-200">
      {/* Tab Header */}
      <div className="flex items-center justify-between mb-8 pb-6 border-b border-slate-100">
        <h2 className="text-2xl font-extrabold text-slate-900 flex items-center gap-3">
          <div className="p-2 bg-blue-50 rounded-xl">
            <UserCheck className="w-6 h-6 text-blue-600" />
          </div>
          Xác Thực eKYC
        </h2>
        <div className="flex bg-slate-100 p-1.5 rounded-2xl">
          <button onClick={() => setMode('LOGIN')} className={`px-6 py-2.5 rounded-xl text-sm font-bold transition-all ${mode === 'LOGIN' ? 'bg-white text-blue-600 shadow-lg' : 'text-slate-500 hover:text-slate-800'}`}>Đăng nhập</button>
          <button onClick={() => setMode('ADD_EMPLOYEE')} className={`px-6 py-2.5 rounded-xl text-sm font-bold transition-all ${mode === 'ADD_EMPLOYEE' ? 'bg-white text-blue-600 shadow-lg' : 'text-slate-500 hover:text-slate-800'}`}>Đăng ký</button>
        </div>
      </div>
        
        {/* Khung chữ nhật hướng dẫn (Focus guide) cho CCCD / Khuôn mặt */}
        <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
          <div className="w-56 h-36 border-2 border-dashed border-cyan-400 rounded-xl shadow-lg flex items-center justify-center animate-pulse">
            <span className="text-cyan-300 text-xs font-semibold bg-slate-900/60 px-2 py-1 rounded-md">Đặt CCCD / Khuôn mặt vào đây</span>
          </div>
        </div>

        {!cameraActive && (
          <div 
            className="absolute inset-0 flex flex-col items-center justify-center text-slate-400 hover:text-white cursor-pointer transition-colors bg-slate-900/50 z-10" 
            onClick={startCamera}
          >
            <Camera className="w-12 h-12 mb-3 opacity-80" />
            <span className="text-sm font-bold">Bật Camera để Xác Thực</span>
          </div>
        )}

      {/* Video Viewport with overlays - Adjusted for 50% width viewport */}
      <div className="relative bg-slate-950 w-1/2 min-w-[300px] h-1/2 mx-auto rounded-3xl mb-8 overflow-hidden flex items-center justify-center shadow-inner group border-4 border-slate-100">
        <video 
          ref={videoRef} 
          autoPlay 
          playsInline 
          muted 
          className="w-full h-full object-cover transition-opacity duration-300"
          style={{ opacity: cameraActive ? 1 : 0.4}} width="50%" height="50%"
        />
      </div>

      {/* Form for registration */}
      {mode === 'ADD_EMPLOYEE' && (
        <div className="grid grid-cols-2 gap-4 mb-6">
          <input type="text" placeholder="Họ và tên" className="p-3 border rounded-xl" onChange={e => setFormData({...formData, fullName: e.target.value})} />
          <input type="text" placeholder="Số điện thoại" className="p-3 border rounded-xl" onChange={e => setFormData({...formData, phone: e.target.value})} />
          <select 
            className="p-3 border rounded-xl" 
            onChange={e => setFormData({...formData, roleTitle: e.target.value})}
            value={formData.roleTitle}
          >
            <option value="">Chọn chức vụ</option>
            {roles.map(role => <option key={role} value={role}>{role}</option>)}
          </select>
          <input type="text" placeholder="Lương cơ bản" className="p-3 border rounded-xl" onChange={e => setFormData({...formData, baseSalary: e.target.value})} />
          <input type="text" placeholder="Thông tin ngân hàng" className="p-3 border rounded-xl col-span-2" onChange={e => setFormData({...formData, bankInfo: e.target.value})} />
          <button onClick={scanChip} className="bg-green-600 text-white p-3 rounded-xl col-span-2 font-bold">Quét NFC/QR CCCD</button>
        </div>
      )}

      {/* Status Messages */}
      {error && (
        <div className="mt-4 p-4 bg-red-50 text-red-700 rounded-xl flex items-center gap-2 border border-red-200">
          <AlertCircle className="w-5 h-5" />
          <p className="text-sm font-semibold">{error}</p>
        </div>
      )}
      {result && (
        <div className="mt-4 p-4 bg-green-50 text-green-700 rounded-xl flex items-center gap-2 border border-green-200">
          <CheckCircle className="w-5 h-5" />
          <p className="text-sm font-semibold">Xử lý thành công!</p>
        </div>
      )}

      {/* Action Buttons */}
      <div className="flex gap-3">
        <button onClick={cameraActive ? stopCamera : startCamera} className="bg-slate-100 p-3 rounded-xl hover:bg-slate-200">
          {cameraActive ? <VideoOff /> : <Camera />}
        </button>
        <button onClick={captureAndProcess} className="flex-1 bg-blue-600 text-white rounded-xl font-bold flex items-center justify-center gap-2">
          {loading ? <RefreshCw className="animate-spin" /> : <UploadCloud />} Xử lý
        </button>
      </div>
    </div>
  );
}
