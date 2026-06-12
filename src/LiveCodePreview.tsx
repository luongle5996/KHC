import React, { useState, useEffect, useRef, useMemo } from "react";
import { 
  Play, 
  RefreshCw, 
  Copy, 
  Check, 
  Trash2, 
  Smartphone, 
  Tablet, 
  Monitor, 
  Code, 
  Sparkles, 
  Maximize2,
  Terminal,
  FileCode,
  Undo
} from "lucide-react";

// Standard code presets
const PRESETS = {
  contractInvoice: `<!DOCTYPE html>
<html lang="vi">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Biểu Mẫu Thanh Toán Hợp Đồng</title>
  <script src="https://cdn.tailwindcss.com"></script>
  <style>
    @keyframes pulse-ring {
      0% { transform: scale(0.95); opacity: 0.8; }
      50% { transform: scale(1.05); opacity: 0.4; }
      100% { transform: scale(0.95); opacity: 0.8; }
    }
    .pulse-effect {
      animation: pulse-ring 2s infinite ease-in-out;
    }
  </style>
</head>
<body class="bg-slate-950 text-slate-100 min-h-screen p-6 font-sans">
  <div class="max-w-3xl mx-auto bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden shadow-2xl">
    
    <!-- Banner -->
    <div class="bg-gradient-to-r from-violet-600 via-indigo-600 to-blue-600 p-6 text-white relative">
      <div class="absolute top-4 right-4 bg-emerald-500/20 text-emerald-300 text-xs px-3 py-1 rounded-full border border-emerald-500/30 font-semibold uppercase tracking-wider flex items-center gap-1.5">
        <span class="w-2 h-2 rounded-full bg-emerald-400 pulse-effect"></span>
        Hồ sơ hợp lệ
      </div>
      <p class="text-xs uppercase tracking-wider text-indigo-200 font-bold mb-1">Ban QLDA Hạ Tầng Đô Thị</p>
      <h1 class="text-2xl font-extrabold tracking-tight">HỢP ĐỒNG THI CÔNG HẠ TẦNG CÂY XANH</h1>
      <p class="text-sm text-indigo-100 mt-2 font-mono">Số HĐ: TH-NT/2026/Gói Cảnh Quan</p>
    </div>

    <!-- Stats grid -->
    <div class="grid grid-cols-3 border-b border-slate-800 bg-slate-900/50">
      <div class="p-4 border-r border-slate-800 text-center">
        <span class="text-[10px] text-slate-400 uppercase font-semibold">Giá trị gốc</span>
        <div class="text-lg font-bold text-blue-400 mt-1">4.50 Tỷ đ</div>
      </div>
      <div class="p-4 border-r border-slate-800 text-center">
        <span class="text-[10px] text-slate-400 uppercase font-semibold">Phụ lục bổ sung</span>
        <div class="text-lg font-bold text-amber-400 mt-1">+500 Tr đ</div>
      </div>
      <div class="p-4 text-center">
        <span class="text-[10px] text-slate-400 uppercase font-semibold">Đã Thanh Toán</span>
        <div class="text-lg font-bold text-emerald-400 mt-1">1.20 Tỷ đ</div>
      </div>
    </div>

    <!-- Details -->
    <div class="p-6 space-y-6">
      <!-- Client Information -->
      <div class="space-y-3">
        <h3 class="text-xs font-bold uppercase tracking-wider text-violet-400">Thông Tin Thực Hiện</h3>
        <div class="grid grid-cols-2 gap-4 text-sm bg-slate-950 p-4 rounded-xl border border-slate-800/80">
          <div>
            <span class="text-slate-500 block text-xs">Chủ đầu tư (Bên A):</span>
            <span class="font-medium text-slate-300">Sở Xây Dựng Đà Nẵng</span>
          </div>
          <div>
            <span class="text-slate-500 block text-xs">Nhà thầu (Bên B):</span>
            <span class="font-medium text-slate-300">QS Construction Corp</span>
          </div>
        </div>
      </div>

      <!-- Payment progress -->
      <div class="space-y-3">
        <div class="flex justify-between items-center">
          <h3 class="text-xs font-bold uppercase tracking-wider text-violet-400">Tiến Độ Giải Ngân</h3>
          <span class="text-xs font-mono font-semibold text-emerald-400">24% Hoàn tất</span>
        </div>
        <div class="bg-slate-950 p-4 rounded-xl border border-slate-800/80">
          <div class="w-full bg-slate-800 h-2.5 rounded-full overflow-hidden mb-2">
            <div class="bg-gradient-to-r from-violet-500 to-emerald-500 h-full rounded-full" style="width: 24%"></div>
          </div>
          <div class="flex justify-between text-xs text-slate-400 mt-1">
            <span>Đã thanh toán: 1.2 Tỷ</span>
            <span>Còn lại: 3.8 Tỷ (Chưa quyết toán)</span>
          </div>
        </div>
      </div>

      <!-- Test interactive script -->
      <div class="pt-2">
        <button onclick="pingMessage()" class="w-full bg-slate-800 hover:bg-slate-700 text-white font-semibold py-2.5 px-4 rounded-xl border border-slate-700 transition active:scale-95 flex items-center justify-center gap-2 text-sm">
          <span>Kiểm tra liên kết Console</span>
        </button>
      </div>
    </div>
  </div>

  <script>
    function pingMessage() {
      console.log("👉 Đã click nút kiểm tra từ biểu mẫu hợp đồng!");
      alert("Đã kết nối live script thành công!");
    }
  </script>
</body>
</html>`,

  milestoneTracker: `<!DOCTYPE html>
<html lang="vi">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Tiến độ cột mốc dự án</title>
  <script src="https://cdn.tailwindcss.com"></script>
</head>
<body class="bg-slate-950 text-slate-100 min-h-screen p-6 font-sans flex items-center justify-center">
  <div class="w-full max-w-lg bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-2xl space-y-6">
    <div class="flex items-center justify-between">
      <div>
        <h2 class="text-lg font-bold text-white">Mốc Nghiệm Thu Dự Án</h2>
        <p class="text-xs text-slate-400">Hạng mục thi công trồng cây & hạ tầng</p>
      </div>
      <span class="bg-blue-500/10 text-blue-400 text-xs px-2.5 py-1 rounded-md border border-blue-500/20 font-mono">Giai đoạn 1</span>
    </div>

    <!-- Timeline container -->
    <div class="relative pl-6 border-l border-slate-800 space-y-6">
      
      <!-- Milestone 1 -->
      <div class="relative">
        <div class="absolute -left-[31px] top-1.5 w-4 h-4 rounded-full bg-emerald-500 border-4 border-slate-900 flex items-center justify-center shadow-lg shadow-emerald-500/20"></div>
        <div>
          <div class="flex justify-between items-start">
            <h4 class="text-sm font-semibold text-slate-200">Đợt 1: Tạm ứng hợp đồng</h4>
            <span class="text-xs text-emerald-400 font-semibold bg-emerald-500/10 px-2 py-0.5 rounded border border-emerald-500/20">Đã nhận</span>
          </div>
          <p class="text-xs text-slate-400 mt-1">Hoàn thành nộp bảo lãnh tạm ứng trị giá 900,000,000 đ</p>
          <span class="text-[10px] text-slate-500 block mt-1">Cập nhật: 01/06/2026</span>
        </div>
      </div>

      <!-- Milestone 2 -->
      <div class="relative">
        <div class="absolute -left-[31px] top-1.5 w-4 h-4 rounded-full bg-amber-500 border-4 border-slate-900 flex items-center justify-center shadow-lg shadow-amber-500/20"></div>
        <div>
          <div class="flex justify-between items-start">
            <h4 class="text-sm font-semibold text-slate-200">Đợt 2: Nghiệm thu hạ tầng nền</h4>
            <span class="text-xs text-amber-400 font-semibold bg-amber-500/10 px-2 py-0.5 rounded border border-amber-500/20">Đang thẩm định</span>
          </div>
          <p class="text-xs text-slate-400 mt-1">Khối lượng hoàn thành nền đất trồng và san gạt đồi cảnh quan đạt 100%</p>
          <span class="text-[10px] text-slate-500 block mt-1">Cập nhật: Hôm qua</span>
        </div>
      </div>

      <!-- Milestone 3 -->
      <div class="relative">
        <div class="absolute -left-[31px] top-1.5 w-4 h-4 rounded-full bg-slate-800 border-4 border-slate-900 flex items-center justify-center"></div>
        <div class="opacity-60">
          <div class="flex justify-between items-start">
            <h4 class="text-sm font-semibold text-slate-300">Đợt 3: Trồng cây xanh đợt 1</h4>
            <span class="text-xs text-slate-400 bg-slate-800 px-2 py-0.5 rounded">Chưa thực hiện</span>
          </div>
          <p class="text-xs text-slate-400 mt-1">Trồng 250 cây bóng mát gỗ quý lớn đường kính D20cm</p>
        </div>
      </div>
    </div>

    <div class="bg-slate-950 p-3.5 rounded-xl border border-slate-800/80 flex items-center justify-between text-xs">
      <span class="text-slate-400 font-medium">Nhấp để chạy lệnh test trong console:</span>
      <button onclick="triggerLog()" class="bg-indigo-600 hover:bg-indigo-500 text-white font-semibold py-1 px-3 rounded-md transition active:scale-95">
        Log sự kiện
      </button>
    </div>
  </div>

  <script>
    function triggerLog() {
      console.log("⚙️ Tiến trình kiểm tra: Gửi yêu cầu cập nhật mốc Đợt 2 từ client...");
      console.info("ℹ️ Status: Thẩm định hồ sơ nghiệm thu kỹ thuật đạt 95%");
    }
  </script>
</body>
</html>`,

  glassmorphicCard: `<!DOCTYPE html>
<html lang="vi">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Giao Diện Kính Mờ Premium</title>
  <script src="https://cdn.tailwindcss.com"></script>
  <style>
    .glass-card {
      background: rgba(17, 28, 36, 0.4);
      backdrop-filter: blur(16px);
      -webkit-backdrop-filter: blur(16px);
      border: 1px solid rgba(255, 255, 255, 0.08);
    }
    .glow-effect:hover {
      box-shadow: 0 0 25px rgba(139, 92, 246, 0.4);
      border-color: rgba(139, 92, 246, 0.4);
    }
  </style>
</head>
<body class="bg-[#0b0f17] text-slate-100 min-h-screen flex items-center justify-center p-6 font-sans overflow-hidden relative">
  <!-- Glowing Background Orbs -->
  <div class="absolute w-72 h-72 rounded-full bg-violet-600/20 blur-[100px] top-1/4 left-1/4 -z-10 animate-pulse"></div>
  <div class="absolute w-72 h-72 rounded-full bg-emerald-600/10 blur-[120px] bottom-1/4 right-1/4 -z-10"></div>

  <!-- Glass Card -->
  <div class="glass-card glow-effect w-full max-w-md p-6 rounded-3xl shadow-2xl transition-all duration-300 transform hover:-translate-y-1">
    <div class="flex items-center gap-4">
      <div class="w-12 h-12 rounded-2xl bg-gradient-to-tr from-violet-600 to-indigo-500 flex items-center justify-center shadow-lg shadow-violet-500/20">
        <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke-width="2" stroke="currentColor" class="w-6 h-6 text-white">
          <path stroke-linecap="round" stroke-linejoin="round" d="M9.813 15.904L9 21l8.982-11.795H14l1-6.104L6 14.896h4.813z" />
        </svg>
      </div>
      <div>
        <h3 class="font-bold text-lg text-white">Thiết Kế Glassmorphism</h3>
        <p class="text-xs text-slate-400">Xu hướng thiết kế giao diện hiện đại</p>
      </div>
    </div>

    <div class="mt-6 space-y-4">
      <p class="text-sm text-slate-300 leading-relaxed">
        Sử dụng kết hợp bộ lọc <code class="bg-slate-900 text-violet-400 px-1.5 py-0.5 rounded font-mono text-xs">backdrop-filter: blur()</code> và đường viền bán trong suốt để tạo ra lớp kính mờ ảo diệu trên nền tối.
      </p>

      <div class="border-t border-white/5 pt-4 flex justify-between items-center">
        <span class="text-xs text-slate-400">Tốc độ render:</span>
        <span class="text-xs font-semibold text-emerald-400 font-mono">~16ms (60 FPS)</span>
      </div>
    </div>

    <div class="mt-6 flex gap-3">
      <button onclick="console.log('🚀 Đã thích thiết kế!')" class="flex-1 bg-white/10 hover:bg-white/15 text-slate-200 font-semibold py-2 px-4 rounded-xl border border-white/5 transition text-sm text-center">
        Bỏ thích
      </button>
      <button onclick="console.warn('⚡ Đã kích hoạt hiệu ứng đặc biệt!')" class="flex-1 bg-violet-600 hover:bg-violet-500 text-white font-semibold py-2 px-4 rounded-xl shadow-lg shadow-violet-500/20 transition text-sm text-center">
        Kích hoạt
      </button>
    </div>
  </div>
</body>
</html>`,

  empty: `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Live Preview Document</title>
  <script src="https://cdn.tailwindcss.com"></script>
</head>
<body class="bg-slate-950 text-slate-100 min-h-screen p-6 flex flex-col items-center justify-center">
  <div class="text-center space-y-2">
    <h1 class="text-2xl font-bold text-white">Hồ Sơ Mẫu Của Bạn</h1>
    <p class="text-sm text-slate-400">Hãy chỉnh sửa code ở khung bên trái để xem kết quả trực quan tại đây.</p>
  </div>
</body>
</html>`
};

export default function LiveCodePreview() {
  const [code, setCode] = useState<string>(PRESETS.contractInvoice);
  const [autoRun, setAutoRun] = useState<boolean>(true);
  const [viewport, setViewport] = useState<"desktop" | "tablet" | "mobile">("desktop");
  const [copySuccess, setCopySuccess] = useState<boolean>(false);
  const [iframeSrcDoc, setIframeSrcDoc] = useState<string>("");
  const [logs, setLogs] = useState<Array<{ type: string; message: string; time: string }>>([]);

  const iframeRef = useRef<HTMLIFrameElement>(null);

  // Load preset template
  const handleLoadPreset = (key: keyof typeof PRESETS) => {
    setCode(PRESETS[key]);
    setLogs([]);
  };

  // Compile final HTML injecting console capture script
  const compileCode = (rawCode: string) => {
    // Inject window.console hooks
    const consoleCaptureScript = `
      <script>
        (function() {
          const _log = console.log;
          const _info = console.info;
          const _warn = console.warn;
          const _error = console.error;

          function sendLogToParent(type, args) {
            const message = Array.from(args).map(arg => {
              if (typeof arg === 'object') {
                try { return JSON.stringify(arg); } catch(e) { return String(arg); }
              }
              return String(arg);
            }).join(' ');
            
            window.parent.postMessage({
              source: 'live-preview-iframe',
              type: type,
              message: message,
              time: new Date().toLocaleTimeString()
            }, '*');
          }

          console.log = function() {
            sendLogToParent('log', arguments);
            _log.apply(console, arguments);
          };
          console.info = function() {
            sendLogToParent('info', arguments);
            _info.apply(console, arguments);
          };
          console.warn = function() {
            sendLogToParent('warn', arguments);
            _warn.apply(console, arguments);
          };
          console.error = function() {
            sendLogToParent('error', arguments);
            _error.apply(console, arguments);
          };
          
          window.addEventListener('error', function(e) {
            sendLogToParent('error', [e.message]);
          });
        })();
      </script>
    `;

    // Try injecting before </head> or just prepend
    if (rawCode.includes("</head>")) {
      return rawCode.replace("</head>", `${consoleCaptureScript}</head>`);
    } else if (rawCode.includes("<head>")) {
      return rawCode.replace("<head>", `<head>${consoleCaptureScript}`);
    } else {
      return `${consoleCaptureScript}${rawCode}`;
    }
  };

  // Run manually or via effect debounce
  const runCode = () => {
    setIframeSrcDoc(compileCode(code));
  };

  // Sync rendering with optional debounce for autoRun
  useEffect(() => {
    if (!autoRun) return;

    const timeout = setTimeout(() => {
      runCode();
    }, 400);

    return () => clearTimeout(timeout);
  }, [code, autoRun]);

  // Run initial compile
  useEffect(() => {
    runCode();
  }, []);

  // Listen to message logs from inside the iframe sandbox
  useEffect(() => {
    const handleIframeMessage = (event: MessageEvent) => {
      if (event.data && event.data.source === "live-preview-iframe") {
        setLogs(prev => [
          ...prev.slice(-49), // limit output logs list
          {
            type: event.data.type,
            message: event.data.message,
            time: event.data.time
          }
        ]);
      }
    };

    window.addEventListener("message", handleIframeMessage);
    return () => window.removeEventListener("message", handleIframeMessage);
  }, []);

  // Copy code helper
  const handleCopyCode = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopySuccess(true);
      setTimeout(() => setCopySuccess(false), 2000);
    } catch (err) {
      console.error("Lỗi khi sao chép mã nguồn:", err);
    }
  };

  // Helper properties to estimate line counts for rendering gutter
  const lineCount = useMemo(() => {
    return code.split("\n").length;
  }, [code]);

  // Sync scroll of lines gutter with textarea
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const gutterRef = useRef<HTMLDivElement>(null);

  const handleScroll = () => {
    if (textareaRef.current && gutterRef.current) {
      gutterRef.current.scrollTop = textareaRef.current.scrollTop;
    }
  };

  return (
    <div className="flex flex-col xl:flex-row gap-5 h-[calc(100vh-190px)] min-h-[500px]">
      
      {/* LEFT: EDITOR CONTAINER */}
      <div className="flex-1 bg-[#152230] rounded-xl border border-[#283b4e]/70 flex flex-col overflow-hidden">
        
        {/* Editor Toolbar Header */}
        <div className="px-4 py-3 border-b border-[#283b4e]/50 flex items-center justify-between flex-wrap gap-2.5 bg-[#172535]">
          <div className="flex items-center gap-2">
            <div className="bg-violet-500/10 text-violet-400 p-1.5 rounded-lg border border-violet-500/20">
              <Code size={16} />
            </div>
            <div>
              <h3 className="text-xs font-bold text-white tracking-wide">Trình Biên Soạn Code Live</h3>
              <p className="text-[10px] text-gray-400">Viết mã HTML, CSS và JavaScript</p>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            {/* Preset select */}
            <div className="flex items-center gap-1">
              <span className="text-[10px] text-gray-400 mr-1 hidden sm:inline">Mẫu có sẵn:</span>
              <select 
                onChange={(e) => handleLoadPreset(e.target.value as keyof typeof PRESETS)}
                className="bg-[#1b2a3a] border border-[#283b4e] text-xs text-slate-300 rounded-lg px-2 py-1.5 focus:outline-none focus:border-[#10b981] transition cursor-pointer"
              >
                <option value="contractInvoice">🧾 Biểu mẫu thanh toán hợp đồng</option>
                <option value="milestoneTracker">📍 Tiến độ mốc nghiệm thu</option>
                <option value="glassmorphicCard">✨ Card kính mờ Premium</option>
                <option value="empty">📄 Mẫu trống</option>
              </select>
            </div>

            {/* Auto Run toggler */}
            <label className="flex items-center gap-2 cursor-pointer bg-[#1b2a3a] border border-[#283b4e] rounded-lg px-2.5 py-1.5 hover:border-[#283b4e]/90 select-none">
              <input 
                type="checkbox" 
                checked={autoRun}
                onChange={() => setAutoRun(!autoRun)}
                className="rounded border-slate-700 bg-slate-800 text-emerald-500 focus:ring-0 focus:ring-offset-0 cursor-pointer w-3.5 h-3.5"
              />
              <span className="text-[10px] text-slate-300 font-semibold uppercase tracking-wider">Tự Render</span>
            </label>
          </div>
        </div>

        {/* Text Area Input with Line Numbers Gutter */}
        <div className="flex-1 flex overflow-hidden relative font-mono text-[13px] bg-[#0c131a] min-h-[200px]">
          {/* Gutter Line Numbers */}
          <div 
            ref={gutterRef}
            className="w-11 py-3 text-right pr-2 text-slate-600 select-none border-r border-[#283b4e]/30 bg-[#0e1720] overflow-hidden leading-[20px]"
          >
            {Array.from({ length: Math.max(1, lineCount) }).map((_, i) => (
              <div key={i}>{i + 1}</div>
            ))}
          </div>

          {/* Text Area */}
          <textarea
            ref={textareaRef}
            value={code}
            onChange={(e) => setCode(e.target.value)}
            onScroll={handleScroll}
            className="flex-1 bg-transparent text-slate-200 p-3 outline-none resize-none overflow-y-auto leading-[20px] focus:ring-0 whitespace-pre"
            placeholder="<!-- Nhập mã HTML/CSS/JS tại đây... -->"
            spellCheck={false}
          />
        </div>

        {/* Action Bottom Bar */}
        <div className="px-4 py-2 bg-[#172535] border-t border-[#283b4e]/50 flex items-center justify-between text-xs">
          <span className="text-gray-500 font-mono text-[11px]">Dòng: {lineCount} | Ký tự: {code.length}</span>
          
          <div className="flex items-center gap-2">
            <button 
              onClick={() => { setCode(""); setLogs([]); }}
              className="text-gray-400 hover:text-red-400 p-1.5 rounded transition flex items-center gap-1"
              title="Xóa toàn bộ mã nguồn"
            >
              <Trash2 size={13} />
              <span className="hidden sm:inline">Xóa</span>
            </button>
            <button 
              onClick={handleCopyCode}
              className={`p-1.5 rounded transition flex items-center gap-1 ${
                copySuccess ? "text-emerald-400" : "text-gray-400 hover:text-white"
              }`}
              title="Sao chép toàn bộ mã nguồn"
            >
              {copySuccess ? <Check size={13} /> : <Copy size={13} />}
              <span>{copySuccess ? "Đã sao chép!" : "Copy"}</span>
            </button>

            {!autoRun && (
              <button 
                onClick={runCode}
                className="bg-emerald-500 hover:bg-emerald-600 text-slate-950 font-bold px-3 py-1.5 rounded-lg flex items-center gap-1 transition cursor-pointer"
              >
                <Play size={13} className="fill-slate-950" />
                <span>Chạy Code</span>
              </button>
            )}
          </div>
        </div>

        {/* Console Log Sub-panel */}
        <div className="h-28 border-t border-[#283b4e]/60 bg-[#0c131a] flex flex-col overflow-hidden shrink-0">
          <div className="px-3 py-1.5 bg-[#0f1922] border-b border-[#283b4e]/40 flex items-center justify-between text-[10px] text-slate-400 select-none">
            <span className="flex items-center gap-1.5 uppercase font-bold tracking-wider text-slate-300">
              <Terminal size={12} className="text-violet-400" />
              Console Mock Output
            </span>
            <button 
              onClick={() => setLogs([])}
              className="hover:text-white text-[9px] transition"
            >
              Dọn dẹp logs
            </button>
          </div>
          <div className="flex-1 overflow-y-auto p-2.5 font-mono text-xs space-y-1">
            {logs.length === 0 ? (
              <span className="text-slate-600 block italic">Chưa có thông báo log từ client preview...</span>
            ) : (
              logs.map((log, i) => (
                <div key={i} className="flex items-start gap-2 text-[11px] leading-[15px] border-b border-white/[0.02] pb-0.5">
                  <span className="text-slate-500 shrink-0 select-none">[{log.time}]</span>
                  <span className={`font-semibold shrink-0 uppercase text-[9px] px-1 rounded ${
                    log.type === "error" ? "bg-red-950 text-red-400 border border-red-500/20" :
                    log.type === "warn" ? "bg-amber-950 text-amber-400 border border-amber-500/20" :
                    log.type === "info" ? "bg-blue-950 text-blue-400 border border-blue-500/20" :
                    "bg-slate-900 text-slate-400 border border-slate-700/30"
                  }`}>
                    {log.type}
                  </span>
                  <span className={`break-all ${
                    log.type === "error" ? "text-red-400 font-semibold" :
                    log.type === "warn" ? "text-amber-400" :
                    log.type === "info" ? "text-blue-400" :
                    "text-slate-300"
                  }`}>
                    {log.message}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>

      </div>

      {/* RIGHT: INTERACTIVE PREVIEW CONTAINER */}
      <div className="flex-1 bg-[#152230] rounded-xl border border-[#283b4e]/70 flex flex-col overflow-hidden">
        
        {/* Device frame header controls */}
        <div className="px-4 py-3 border-b border-[#283b4e]/50 flex items-center justify-between flex-wrap gap-2.5 bg-[#172535]">
          <div className="flex items-center gap-1.5">
            {/* Simulated browser window dots */}
            <div className="flex gap-1.5 mr-2">
              <span className="w-2.5 h-2.5 rounded-full bg-red-500/90 block"></span>
              <span className="w-2.5 h-2.5 rounded-full bg-yellow-500/90 block"></span>
              <span className="w-2.5 h-2.5 rounded-full bg-green-500/90 block"></span>
            </div>
            <span className="text-xs font-bold text-white hidden md:inline">Giao Diện Mẫu (Live Preview)</span>
          </div>

          {/* Viewport Width controllers */}
          <div className="flex items-center bg-[#0d151e] border border-[#283b4e]/70 rounded-lg p-0.5">
            <button 
              onClick={() => setViewport("desktop")}
              className={`p-1.5 rounded-md transition ${
                viewport === "desktop" ? "bg-violet-600 text-white" : "text-gray-400 hover:text-white"
              }`}
              title="Chế độ Desktop"
            >
              <Monitor size={14} />
            </button>
            <button 
              onClick={() => setViewport("tablet")}
              className={`p-1.5 rounded-md transition ${
                viewport === "tablet" ? "bg-violet-600 text-white" : "text-gray-400 hover:text-white"
              }`}
              title="Chế độ Máy tính bảng (768px)"
            >
              <Tablet size={14} />
            </button>
            <button 
              onClick={() => setViewport("mobile")}
              className={`p-1.5 rounded-md transition ${
                viewport === "mobile" ? "bg-violet-600 text-white" : "text-gray-400 hover:text-white"
              }`}
              title="Chế độ Điện thoại di động (375px)"
            >
              <Smartphone size={14} />
            </button>
          </div>

          <div className="flex items-center gap-1.5">
            {/* Manual Reload */}
            <button 
              onClick={runCode}
              className="text-gray-400 hover:text-white p-1.5 rounded transition bg-[#1b2a3a] border border-[#283b4e]/80"
              title="Tải lại khung hiển thị"
            >
              <RefreshCw size={13} />
            </button>
          </div>
        </div>

        {/* Browser simulated Address Bar */}
        <div className="px-4 py-2 border-b border-[#283b4e]/40 bg-[#0f1922] flex items-center justify-between gap-3 text-xs select-none">
          <div className="flex items-center gap-1.5 text-slate-500">
            <span className="text-[10px] font-bold">ADDRESS:</span>
          </div>
          <div className="flex-1 bg-[#090e13] border border-[#283b4e]/40 rounded-md py-1 px-3 text-[11px] font-mono text-emerald-500/80 truncate">
            https://nexus.kisu.vn/live-preview-studio
          </div>
          <span className="text-[10px] text-slate-500 uppercase tracking-widest font-mono">sandbox</span>
        </div>

        {/* Live Rendering Area (Iframe within container resizing based on viewport status) */}
        <div className="flex-1 bg-[#090e13] flex items-center justify-center p-4 overflow-y-auto">
          <div 
            className="h-full bg-slate-950 rounded-lg overflow-hidden border border-white/5 transition-all duration-300 shadow-xl flex flex-col"
            style={{
              width: viewport === "desktop" ? "100%" : viewport === "tablet" ? "768px" : "375px",
              maxWidth: "100%"
            }}
          >
            {iframeSrcDoc ? (
              <iframe
                ref={iframeRef}
                title="Live preview sandbox frame"
                srcDoc={iframeSrcDoc}
                sandbox="allow-scripts allow-modals"
                className="w-full h-full border-none bg-slate-950 flex-1"
              />
            ) : (
              <div className="w-full h-full flex flex-col items-center justify-center text-slate-500 gap-2 p-6 text-center">
                <Sparkles size={28} className="text-slate-600 animate-pulse" />
                <span className="text-xs">Đang chuẩn bị khung biên dịch live preview...</span>
              </div>
            )}
          </div>
        </div>

      </div>

    </div>
  );
}
