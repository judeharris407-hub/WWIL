'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { 
  MessageSquareText, 
  Mail, 
  Copy, 
  Check, 
  Headphones, 
  Clock 
} from 'lucide-react';

export default function GlobalSupportSection() {
  const [copiedEmail, setCopiedEmail] = useState(false);

  // 1. Smartsupp Live Chat Trigger
  const handleOpenSmartsupp = () => {
    if (typeof window !== 'undefined' && (window as any).smartsupp) {
      try {
        (window as any).smartsupp('chat:show');
        (window as any).smartsupp('chat:open');
        return;
      } catch (err) {
        console.warn('Smartsupp opener triggered error:', err);
      }
    }

    // Graceful fallback: open direct operations email if chat loader is blocked/initializing
    if (typeof window !== 'undefined') {
      window.location.href =
        'mailto:operations@transglobe-logistics.com?subject=TransGlobe-Logistics%20Live%20Support';
    }
  };

  // 3. Copy Email to Clipboard
  const handleCopyEmail = () => {
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      navigator.clipboard.writeText('operations@transglobe-logistics.com');
      setCopiedEmail(true);
      setTimeout(() => setCopiedEmail(false), 2400);
    }
  };

  return (
    <section className="relative bg-wwil-navy-950 text-white py-16 lg:py-24 overflow-hidden border-t border-slate-800">
      
      {/* Background Logistics Photography with Balanced Directional Scrim */}
      <div className="absolute inset-0 pointer-events-none">
        <img
          src="/assets/warehouse2.avif"
          alt="TransGlobe-Logistics Operations Command Center"
          className="absolute inset-0 w-full h-full object-cover scale-105"
        />
        {/* Balanced Dark Slate Overlay (bg-gradient-to-r from-slate-900/85 via-slate-900/65 to-slate-900/50) */}
        <div className="absolute inset-0 bg-gradient-to-r from-slate-950/90 via-slate-900/70 to-slate-900/50"></div>
        <div className="absolute top-1/4 -left-32 w-80 h-80 bg-[#2563EB]/15 rounded-full blur-3xl"></div>
        <div className="absolute bottom-1/4 -right-32 w-80 h-80 bg-blue-600/10 rounded-full blur-3xl"></div>
      </div>

      <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-12">
        
        {/* Header Block */}
        <div className="max-w-3xl space-y-4">
          <div className="inline-flex items-center gap-2.5 px-3.5 py-1.5 rounded-full bg-slate-900/90 border border-slate-700/80 text-xs font-semibold tracking-wider uppercase text-slate-300">
            <span className="w-2.5 h-2.5 rounded-full bg-[#2563EB] beacon-pulse"></span>
            <span>24/7 Global Customer Support &amp; Live Dispatch</span>
          </div>

          <h2 className="font-display font-extrabold text-3xl sm:text-4xl lg:text-5xl text-white tracking-tight leading-tight">
            Direct Line to Our <span className="text-[#2563EB]">Logistics Controllers</span>
          </h2>

          <p className="text-slate-300 text-base sm:text-lg leading-relaxed">
            No endless robot queues. Connect in real time with certified freight forwarders and licensed customs specialists across all international trade zones.
          </p>
        </div>

        {/* 2 Active Support Channels Grid (Smartsupp Live Chat & Operations Email) */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 lg:gap-8 items-stretch">
          
          {/* Card 1: Live Chat Support (Smartsupp) */}
          <div className="bg-white rounded-2xl p-6 sm:p-8 shadow-xl border border-slate-100 flex flex-col justify-between group hover:border-blue-300 hover:shadow-2xl hover:shadow-blue-900/10 transition-all duration-300">
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div className="w-12 h-12 rounded-xl bg-blue-50 text-[#2563EB] flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
                  <MessageSquareText className="w-6 h-6" />
                </div>
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-[11px] font-bold">
                  <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
                  Online Now
                </span>
              </div>

              <div>
                <h3 className="font-display font-bold text-xl text-slate-900">Live Chat Support</h3>
                <p className="text-xs font-medium text-slate-500 mt-0.5">Real-time Telemetry &amp; Consignment Queries</p>
              </div>

              <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                Chat directly with our central dispatch room for instant status confirmation, rerouting requests, and customs hold resolutions.
              </p>
            </div>

            <div className="pt-6 mt-6 border-t border-slate-100 space-y-3">
              <button
                type="button"
                onClick={handleOpenSmartsupp}
                className="w-full inline-flex items-center justify-center gap-2 px-5 py-3.5 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white font-bold text-xs uppercase tracking-wider shadow-lg shadow-blue-500/20 transition-all transform hover:-translate-y-0.5 active:translate-y-0"
              >
                <Headphones className="w-4 h-4" />
                <span>Start Live Chat</span>
              </button>
              <div className="flex items-center justify-center gap-1.5 text-[11px] text-slate-400">
                <Clock className="w-3.5 h-3.5 text-[#2563EB]" />
                <span>Average pickup: &lt; 30 seconds</span>
              </div>
            </div>
          </div>

          {/* Card 2: Direct Operations Email */}
          <div className="bg-white rounded-2xl p-6 sm:p-8 shadow-xl border border-slate-100 flex flex-col justify-between group hover:border-blue-300 hover:shadow-2xl hover:shadow-blue-900/10 transition-all duration-300">
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div className="w-12 h-12 rounded-xl bg-blue-50 text-[#2563EB] flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
                  <Mail className="w-6 h-6" />
                </div>
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-blue-50 text-[#2563EB] border border-blue-200 text-[11px] font-bold">
                  &lt; 15 Min SLA
                </span>
              </div>

              <div>
                <h3 className="font-display font-bold text-xl text-slate-900">Direct Operations Email</h3>
                <p className="text-xs font-mono font-semibold text-slate-600 mt-0.5 truncate">
                  operations@transglobe-logistics.com
                </p>
              </div>

              <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                Submit enterprise rate requests, customs declaration documents, or commercial cargo claims directly to our central dispatch queue.
              </p>
            </div>

            <div className="pt-6 mt-6 border-t border-slate-100 space-y-2.5">
              <div className="grid grid-cols-2 gap-2">
                <a
                  href="mailto:operations@transglobe-logistics.com?subject=TransGlobe-Logistics%20Operations%20Inquiry"
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-3 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs uppercase tracking-wider transition-colors shadow-sm"
                >
                  <Mail className="w-3.5 h-3.5" />
                  <span>Send Mail</span>
                </a>

                <button
                  type="button"
                  onClick={handleCopyEmail}
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-3 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold text-xs uppercase tracking-wider transition-colors border border-slate-200"
                  title="Copy email address to clipboard"
                >
                  {copiedEmail ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-600" />
                      <span className="text-emerald-700">Copied!</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5 text-slate-500" />
                      <span>Copy</span>
                    </>
                  )}
                </button>
              </div>

              <div className="flex items-center justify-center gap-1.5 text-[11px] text-slate-400">
                <Clock className="w-3.5 h-3.5 text-[#2563EB]" />
                <span>24/7 Dedicated Freight Dispatchers</span>
              </div>
            </div>
          </div>

        </div>

        {/* Bottom Assurance Strip */}
        <div className="pt-6 border-t border-slate-800/80 flex flex-wrap items-center justify-between gap-4 text-xs text-slate-400">
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-emerald-400"></span>
            <span className="text-slate-300 font-medium">All central terminals &amp; port offices active worldwide</span>
          </div>
          <div className="flex items-center gap-4">
            <Link href="/contact" className="hover:text-white transition-colors underline underline-offset-4">
              View Regional Office Addresses &rarr;
            </Link>
          </div>
        </div>

      </div>

    </section>
  );
}
