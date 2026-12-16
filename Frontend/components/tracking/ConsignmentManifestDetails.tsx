'use client';

import React from 'react';
import {
  Building2,
  Download,
  FileText,
  Mail,
  MapPin,
  Phone,
  RefreshCw,
  User,
} from 'lucide-react';
import { Shipment } from '@/lib/trackingData';
import { TransGlobeEmblem } from '@/components/TransGlobeLogo';
import { calculateProgressPercent, formatScheduleTimestamp } from '@/utils/routeInterpolation';

interface ConsignmentManifestDetailsProps {
  shipment: Shipment;
  onDownloadPdf: () => void;
  isGeneratingPdf?: boolean;
}

function hasValue(val: string | number | null | undefined): boolean {
  if (val === null || val === undefined) return false;
  const str = String(val).trim();
  return str.length > 0 && str !== '—';
}

function formatDateTime(raw?: string, fallback?: string): string | null {
  if (raw) {
    const parsed = new Date(raw);
    if (!isNaN(parsed.getTime())) {
      return parsed.toLocaleString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });
    }
  }
  return hasValue(fallback) ? String(fallback).trim() : null;
}

function getStatusBadgeClasses(status: Shipment['status']): string {
  switch (status) {
    case 'Delivered':
      return 'bg-emerald-50 text-emerald-700 border-emerald-200';
    case 'Out for Delivery':
      return 'bg-sky-50 text-sky-700 border-sky-200';
    case 'On Hold / Customs':
      return 'bg-amber-50 text-amber-700 border-amber-200';
    case 'In Transit':
      return 'bg-blue-50 text-[#2563EB] border-blue-200';
    default:
      return 'bg-slate-100 text-slate-700 border-slate-200';
  }
}

export default function ConsignmentManifestDetails({
  shipment,
  onDownloadPdf,
  isGeneratingPdf = false,
}: ConsignmentManifestDetailsProps) {
  const departureDisplay = formatScheduleTimestamp(shipment.departure_at, shipment.departedAt);
  const resolvedDepartureDisplay = departureDisplay === 'Pending Schedule' ? 'Scheduled' : departureDisplay;
  const etaDisplay = formatScheduleTimestamp(shipment.eta_at, shipment.eta);
  const progressPct = calculateProgressPercent(shipment);
  const shipperAddress = shipment.senderAddress || shipment.origin.name;
  const receiverAddress = shipment.receiverAddress || shipment.destination.name;

  const hasCargoNote = hasValue(shipment.description) || hasValue(shipment.remarks);
  const hasPackages = Array.isArray(shipment.packages) && shipment.packages.length > 0;

  return (
    <div className="space-y-6">
      {/* 1. CONSIGNMENT OVERVIEW & LOGISTICS ROUTING */}
      <div className="bg-white rounded-2xl p-6 shadow-sm border border-slate-200/80">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between pb-5 mb-5 border-b border-slate-100 gap-4">
          <div className="flex items-start gap-4">
            <div className="p-1 rounded-xl bg-[#0F172A] shadow-md shrink-0">
              <TransGlobeEmblem className="w-11 h-11" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs uppercase font-bold text-slate-400 tracking-wider">
                  Consignment Overview
                </span>
                <span className="text-[10px] font-mono uppercase bg-blue-50 text-[#2563EB] font-bold px-2 py-0.5 rounded border border-blue-200/60">
                  Official Waybill
                </span>
                <span
                  className={`text-[10px] uppercase font-bold px-2 py-0.5 rounded border ${getStatusBadgeClasses(
                    shipment.status
                  )}`}
                >
                  {shipment.status} ({progressPct}%)
                </span>
              </div>
              <h3 className="font-display font-extrabold text-xl sm:text-2xl text-[#0F172A] mt-0.5">
                Logistics Routing &amp; Manifest Details
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Tracking ID:{' '}
                <span className="font-mono font-semibold text-[#0F172A]">{shipment.id}</span>
                {hasValue(shipment.carrier) && (
                  <>
                    {' · '}
                    <span className="font-medium text-slate-600">{shipment.carrier}</span>
                  </>
                )}
                {hasValue(shipment.serviceLevel) && (
                  <>
                    {' · '}
                    <span className="font-medium text-slate-600">{shipment.serviceLevel}</span>
                  </>
                )}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={onDownloadPdf}
              disabled={isGeneratingPdf}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#0F172A] hover:bg-slate-800 text-white text-xs font-semibold transition-colors shadow-sm disabled:opacity-60 disabled:cursor-not-allowed"
            >
              {isGeneratingPdf ? (
                <RefreshCw className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Download className="w-3.5 h-3.5" />
              )}
              <span>{isGeneratingPdf ? 'Generating PDF...' : 'Download Manifest PDF'}</span>
            </button>
          </div>
        </div>

        {/* Executive Route, Mode & Payload Summary */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4 p-4 sm:p-5 bg-slate-50/80 rounded-xl border border-slate-200/80">
          <div>
            <span className="text-[11px] font-medium text-slate-500 block">Origin Terminal</span>
            <strong className="text-sm font-bold text-[#0F172A] block truncate mt-0.5">
              {shipment.origin.name}
            </strong>
            <span className="text-[11px] text-slate-400 truncate block">
              {shipment.origin.portCode} &bull; {shipment.origin.country}
            </span>
          </div>

          <div>
            <span className="text-[11px] font-medium text-slate-500 block">Destination Port</span>
            <strong className="text-sm font-bold text-[#0F172A] block truncate mt-0.5">
              {shipment.destination.name}
            </strong>
            <span className="text-[11px] text-slate-400 truncate block">
              {shipment.destination.portCode} &bull; {shipment.destination.country}
            </span>
          </div>

          <div>
            <span className="text-[11px] font-medium text-slate-500 block">
              Departure &amp; Mode
            </span>
            <strong className="text-sm font-bold text-[#0F172A] font-mono block truncate mt-0.5">
              {resolvedDepartureDisplay}
            </strong>
            <span className="text-[11px] text-[#2563EB] font-medium truncate block">
              {shipment.transportMode || `${shipment.type} Freight`}
            </span>
          </div>

          <div>
            <span className="text-[11px] font-medium text-slate-500 block">
              Scheduled ETA
            </span>
            <strong className="text-sm font-bold text-[#0F172A] font-mono block truncate mt-0.5">
              {etaDisplay}
            </strong>
            <span className="text-[11px] text-emerald-700 font-medium truncate block">
              Route Progress: {progressPct}%
            </span>
          </div>

          <div>
            <span className="text-[11px] font-medium text-slate-500 block">
              Cargo Payload (Weight)
            </span>
            <strong className="text-sm font-bold text-[#0F172A] font-mono block truncate mt-0.5">
              {hasValue(shipment.weight) ? shipment.weight : 'Standard'}
            </strong>
            {hasValue(shipment.pieces) && (
              <span className="text-[11px] text-slate-400 font-mono truncate block">
                {shipment.pieces}
              </span>
            )}
          </div>
        </div>

        {/* Concise Cargo / Service Note (only rendered when description or remarks exist) */}
        {hasCargoNote && (
          <div className="mt-4 px-4 py-3.5 rounded-xl bg-blue-50/50 border border-blue-100 flex items-start gap-3">
            <FileText className="w-4 h-4 text-[#2563EB] shrink-0 mt-0.5" />
            <div className="text-xs text-slate-700 space-y-1 leading-relaxed">
              <span className="text-[10px] font-bold uppercase tracking-wider text-[#2563EB] block">
                Cargo / Service Note
              </span>
              {hasValue(shipment.description) && (
                <p className="text-slate-700">{shipment.description}</p>
              )}
              {hasValue(shipment.remarks) && (
                <p className="text-slate-500">
                  <strong className="text-slate-700 font-semibold">Remarks:</strong>{' '}
                  {shipment.remarks}
                </p>
              )}
            </div>
          </div>
        )}
      </div>

      {/* 2. SHIPPER & RECEIVER INFORMATION CARDS (2-Column Balanced Grid, No Empty Placeholders) */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Shipper Information */}
        <div className="bg-white rounded-2xl p-6 shadow-sm border border-slate-200/80">
          <div className="flex items-center justify-between pb-4 mb-4 border-b border-slate-100">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-[#0F172A] text-white flex items-center justify-center shrink-0">
                <User className="w-4 h-4" />
              </div>
              <div>
                <span className="text-[11px] uppercase font-bold tracking-wider text-slate-400 block">
                  Consignor Details
                </span>
                <h4 className="font-display font-bold text-base text-[#0F172A]">
                  Shipper Information
                </h4>
              </div>
            </div>
            <span className="text-[10px] font-mono uppercase px-2 py-0.5 rounded bg-slate-100 text-slate-600 font-semibold">
              Origin Party
            </span>
          </div>

          <dl className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
            {hasValue(shipment.senderName) && (
              <div>
                <dt className="text-slate-400 font-medium mb-0.5">Contact Name</dt>
                <dd className="font-semibold text-[#0F172A] text-sm">{shipment.senderName}</dd>
              </div>
            )}

            {hasValue(shipment.senderCompany) && (
              <div>
                <dt className="text-slate-400 font-medium mb-0.5 flex items-center gap-1">
                  <Building2 className="w-3 h-3 text-slate-400" />
                  <span>Company</span>
                </dt>
                <dd className="font-semibold text-slate-700">{shipment.senderCompany}</dd>
              </div>
            )}

            {hasValue(shipperAddress) && (
              <div className="sm:col-span-2">
                <dt className="text-slate-400 font-medium mb-0.5 flex items-center gap-1">
                  <MapPin className="w-3 h-3 text-[#2563EB]" />
                  <span>Address / Location</span>
                </dt>
                <dd className="font-medium text-slate-700">{shipperAddress}</dd>
              </div>
            )}

            {hasValue(shipment.senderPhone) && (
              <div>
                <dt className="text-slate-400 font-medium mb-0.5 flex items-center gap-1">
                  <Phone className="w-3 h-3 text-slate-400" />
                  <span>Phone</span>
                </dt>
                <dd className="font-mono text-slate-700">{shipment.senderPhone}</dd>
              </div>
            )}

            {hasValue(shipment.senderEmail) && (
              <div>
                <dt className="text-slate-400 font-medium mb-0.5 flex items-center gap-1">
                  <Mail className="w-3 h-3 text-slate-400" />
                  <span>Email</span>
                </dt>
                <dd className="text-slate-700 break-all">{shipment.senderEmail}</dd>
              </div>
            )}
          </dl>
        </div>

        {/* Receiver Information */}
        <div className="bg-white rounded-2xl p-6 shadow-sm border border-slate-200/80">
          <div className="flex items-center justify-between pb-4 mb-4 border-b border-slate-100">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-[#2563EB] text-white flex items-center justify-center shrink-0">
                <User className="w-4 h-4" />
              </div>
              <div>
                <span className="text-[11px] uppercase font-bold tracking-wider text-slate-400 block">
                  Consignee Details
                </span>
                <h4 className="font-display font-bold text-base text-[#0F172A]">
                  Receiver Information
                </h4>
              </div>
            </div>
            <span className="text-[10px] font-mono uppercase px-2 py-0.5 rounded bg-blue-50 text-[#2563EB] border border-blue-200/60 font-semibold">
              Destination Party
            </span>
          </div>

          <dl className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
            {hasValue(shipment.receiverName) && (
              <div>
                <dt className="text-slate-400 font-medium mb-0.5">Contact Name</dt>
                <dd className="font-semibold text-[#0F172A] text-sm">{shipment.receiverName}</dd>
              </div>
            )}

            {hasValue(shipment.receiverCompany) && (
              <div>
                <dt className="text-slate-400 font-medium mb-0.5 flex items-center gap-1">
                  <Building2 className="w-3 h-3 text-slate-400" />
                  <span>Company</span>
                </dt>
                <dd className="font-semibold text-slate-700">{shipment.receiverCompany}</dd>
              </div>
            )}

            {hasValue(receiverAddress) && (
              <div className="sm:col-span-2">
                <dt className="text-slate-400 font-medium mb-0.5 flex items-center gap-1">
                  <MapPin className="w-3 h-3 text-[#2563EB]" />
                  <span>Address / Location</span>
                </dt>
                <dd className="font-medium text-slate-700">{receiverAddress}</dd>
              </div>
            )}

            {hasValue(shipment.recipientPhone) && (
              <div>
                <dt className="text-slate-400 font-medium mb-0.5 flex items-center gap-1">
                  <Phone className="w-3 h-3 text-slate-400" />
                  <span>Phone</span>
                </dt>
                <dd className="font-mono text-slate-700">{shipment.recipientPhone}</dd>
              </div>
            )}

            {hasValue(shipment.recipientEmail) && (
              <div>
                <dt className="text-slate-400 font-medium mb-0.5 flex items-center gap-1">
                  <Mail className="w-3 h-3 text-slate-400" />
                  <span>Email</span>
                </dt>
                <dd className="text-slate-700 break-all">{shipment.recipientEmail}</dd>
              </div>
            )}
          </dl>
        </div>
      </div>

      {/* 3. ITEMIZED PACKAGE BREAKDOWN (Only rendered when itemized packages exist) */}
      {hasPackages && shipment.packages && (
        <div className="bg-white rounded-2xl p-6 shadow-sm border border-slate-200/80">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-4 mb-4 border-b border-slate-100 gap-2">
            <div>
              <span className="text-[11px] uppercase font-bold tracking-wider text-slate-400 block">
                Itemized Waybill Schedule
              </span>
              <h4 className="font-display font-bold text-lg text-[#0F172A]">
                Package &amp; Cargo Breakdown
              </h4>
            </div>
            <span className="text-xs font-mono text-slate-500">
              {shipment.packages.length} {shipment.packages.length === 1 ? 'Item' : 'Items'}
            </span>
          </div>

          <div className="overflow-x-auto rounded-xl border border-slate-200/80">
            <table className="w-full text-left border-collapse min-w-[540px]">
              <thead>
                <tr className="bg-[#0F172A] text-white text-[11px] uppercase tracking-wider">
                  <th className="py-3 px-4 font-semibold">#</th>
                  <th className="py-3 px-4 font-semibold">Description</th>
                  <th className="py-3 px-4 font-semibold">Packaging</th>
                  <th className="py-3 px-4 font-semibold text-right">Quantity</th>
                  <th className="py-3 px-4 font-semibold text-right">Dimensions / Vol.</th>
                  <th className="py-3 px-4 font-semibold text-right">Weight</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-xs">
                {shipment.packages.map((item, idx) => (
                  <tr key={item.id ?? idx} className="hover:bg-slate-50/80 transition-colors">
                    <td className="py-3 px-4 font-mono text-slate-500 font-semibold">
                      {String(idx + 1).padStart(2, '0')}
                    </td>
                    <td className="py-3 px-4 text-[#0F172A] font-medium">
                      {hasValue(item.description) ? item.description : 'Cargo Item'}
                      {hasValue(item.reference) && (
                        <span className="block font-mono text-[11px] text-slate-400 mt-0.5">
                          Ref: {item.reference}
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-slate-600">
                      {hasValue(item.packageType) ? item.packageType : 'Standard'}
                    </td>
                    <td className="py-3 px-4 text-right font-mono font-semibold text-[#0F172A]">
                      {hasValue(item.quantity) ? item.quantity : '1'}
                    </td>
                    <td className="py-3 px-4 text-right font-mono text-slate-600">
                      {hasValue(item.dimensions || item.volume)
                        ? item.dimensions || item.volume
                        : 'Standard'}
                    </td>
                    <td className="py-3 px-4 text-right font-mono font-bold text-[#0F172A]">
                      {hasValue(item.weight) ? item.weight : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
