'use client';

import React from 'react';
import {
  Building2,
  Calendar,
  CreditCard,
  Download,
  FileText,
  Mail,
  MapPin,
  Package,
  Phone,
  Plane,
  RefreshCw,
  Scale,
  Ship,
  Truck,
  User,
} from 'lucide-react';
import { Shipment } from '@/lib/trackingData';
import { TransGlobeEmblem } from '@/components/TransGlobeLogo';

interface ConsignmentManifestDetailsProps {
  shipment: Shipment;
  onDownloadPdf: () => void;
  isGeneratingPdf?: boolean;
}

function displayValue(val: string | number | null | undefined): string {
  if (val === null || val === undefined) return '—';
  const str = String(val).trim();
  return str.length > 0 ? str : '—';
}

function formatDateTime(raw?: string, fallback?: string): string {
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
  return displayValue(fallback);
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

function ModeIcon({ type }: { type: Shipment['type'] }) {
  if (type === 'Ocean') return <Ship className="w-3.5 h-3.5 text-[#2563EB]" />;
  if (type === 'Ground') return <Truck className="w-3.5 h-3.5 text-[#2563EB]" />;
  return <Plane className="w-3.5 h-3.5 text-[#2563EB]" />;
}

export default function ConsignmentManifestDetails({
  shipment,
  onDownloadPdf,
  isGeneratingPdf = false,
}: ConsignmentManifestDetailsProps) {
  const departureDisplay = formatDateTime(shipment.departure_at, shipment.departedAt);
  const etaDisplay = shipment.eta_at
    ? `${displayValue(shipment.eta)} (${formatDateTime(shipment.eta_at)})`
    : displayValue(shipment.eta);

  const volumetricDetails = [
    shipment.dimensions ? `Dims: ${shipment.dimensions}` : null,
    shipment.volumeCbm ? `Vol: ${shipment.volumeCbm}` : null,
    shipment.volumetricWeight ? `Vol. Wt: ${shipment.volumetricWeight}` : null,
  ]
    .filter(Boolean)
    .join(' · ');

  const packageRows =
    shipment.packages && shipment.packages.length > 0
      ? shipment.packages
      : [
          {
            id: 1,
            description: shipment.description || `${shipment.type} Freight Consignment`,
            packageType: shipment.pieces !== '—' ? shipment.pieces : 'Standard Cargo',
            quantity: shipment.quantity ?? (shipment.pieces !== '—' ? shipment.pieces : '1'),
            dimensions: shipment.dimensions || shipment.volumeCbm || '—',
            weight: shipment.weight || '—',
          },
        ];

  return (
    <div className="space-y-6">
      {/* 1. CONSIGNMENT OVERVIEW & PRIMARY SUMMARY */}
      <div className="bg-white rounded-2xl p-6 sm:p-8 shadow-sm border border-slate-200">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between pb-6 mb-6 border-b border-slate-100 gap-4">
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
                  {shipment.status}
                </span>
              </div>
              <h3 className="font-display font-extrabold text-2xl text-[#0F172A] mt-0.5">
                Logistics Routing &amp; Manifest Details
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Tracking ID:{' '}
                <span className="font-mono font-semibold text-[#0F172A]">{shipment.id}</span>
                {' · '}
                Service: <span className="font-semibold text-slate-700">{shipment.serviceLevel}</span>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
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

        {/* Quick-Glance Route & Payload Tiles */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 p-4 sm:p-5 bg-slate-50 rounded-xl border border-slate-200">
          <div>
            <span className="text-[11px] font-medium text-slate-500 block">Origin Terminal</span>
            <strong className="text-sm font-bold text-[#0F172A] block truncate">
              {displayValue(shipment.origin.name)}
            </strong>
            <span className="text-[11px] text-slate-400 truncate block">
              {shipment.origin.portCode} &bull; {shipment.origin.country}
            </span>
          </div>

          <div>
            <span className="text-[11px] font-medium text-slate-500 block">Destination Port</span>
            <strong className="text-sm font-bold text-[#0F172A] block truncate">
              {displayValue(shipment.destination.name)}
            </strong>
            <span className="text-[11px] text-slate-400 truncate block">
              {shipment.destination.portCode} &bull; {shipment.destination.country}
            </span>
          </div>

          <div>
            <span className="text-[11px] font-medium text-slate-500 block">Estimated Arrival</span>
            <strong className="text-sm font-bold text-[#2563EB] font-mono block truncate">
              {displayValue(shipment.eta)}
            </strong>
            <span className="text-[11px] text-slate-400 truncate block">
              {displayValue(shipment.transportMode || shipment.type)}
            </span>
          </div>

          <div>
            <span className="text-[11px] font-medium text-slate-500 block">Cargo Payload</span>
            <strong className="text-sm font-bold text-[#0F172A] font-mono block truncate">
              {displayValue(shipment.weight)}
            </strong>
            <span className="text-[11px] text-slate-400 font-mono truncate block">
              {displayValue(shipment.pieces)}
            </span>
          </div>
        </div>
      </div>

      {/* 2. SHIPPER & RECEIVER INFORMATION CARDS */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Shipper Card */}
        <div className="bg-white rounded-2xl p-6 shadow-sm border border-slate-200">
          <div className="flex items-center justify-between pb-4 mb-4 border-b border-slate-100">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-slate-900 text-white flex items-center justify-center shrink-0">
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
            <div>
              <dt className="text-slate-400 font-medium mb-0.5">Contact Name</dt>
              <dd className="font-semibold text-[#0F172A] text-sm">
                {displayValue(shipment.senderName)}
              </dd>
            </div>
            <div>
              <dt className="text-slate-400 font-medium mb-0.5 flex items-center gap-1">
                <Building2 className="w-3 h-3 text-slate-400" />
                <span>Company</span>
              </dt>
              <dd className="font-semibold text-slate-700">
                {displayValue(shipment.senderCompany)}
              </dd>
            </div>
            <div className="sm:col-span-2">
              <dt className="text-slate-400 font-medium mb-0.5 flex items-center gap-1">
                <MapPin className="w-3 h-3 text-[#2563EB]" />
                <span>Address / Location</span>
              </dt>
              <dd className="font-medium text-slate-700">
                {displayValue(shipment.senderAddress || shipment.origin.name)}
              </dd>
            </div>
            <div>
              <dt className="text-slate-400 font-medium mb-0.5 flex items-center gap-1">
                <Phone className="w-3 h-3 text-slate-400" />
                <span>Phone</span>
              </dt>
              <dd className="font-mono text-slate-700">
                {displayValue(shipment.senderPhone)}
              </dd>
            </div>
            <div>
              <dt className="text-slate-400 font-medium mb-0.5 flex items-center gap-1">
                <Mail className="w-3 h-3 text-slate-400" />
                <span>Email</span>
              </dt>
              <dd className="text-slate-700 break-all">
                {displayValue(shipment.senderEmail)}
              </dd>
            </div>
          </dl>
        </div>

        {/* Receiver Card */}
        <div className="bg-white rounded-2xl p-6 shadow-sm border border-slate-200">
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
            <div>
              <dt className="text-slate-400 font-medium mb-0.5">Contact Name</dt>
              <dd className="font-semibold text-[#0F172A] text-sm">
                {displayValue(shipment.receiverName)}
              </dd>
            </div>
            <div>
              <dt className="text-slate-400 font-medium mb-0.5 flex items-center gap-1">
                <Building2 className="w-3 h-3 text-slate-400" />
                <span>Company</span>
              </dt>
              <dd className="font-semibold text-slate-700">
                {displayValue(shipment.receiverCompany)}
              </dd>
            </div>
            <div className="sm:col-span-2">
              <dt className="text-slate-400 font-medium mb-0.5 flex items-center gap-1">
                <MapPin className="w-3 h-3 text-[#2563EB]" />
                <span>Address / Location</span>
              </dt>
              <dd className="font-medium text-slate-700">
                {displayValue(shipment.receiverAddress || shipment.destination.name)}
              </dd>
            </div>
            <div>
              <dt className="text-slate-400 font-medium mb-0.5 flex items-center gap-1">
                <Phone className="w-3 h-3 text-slate-400" />
                <span>Phone</span>
              </dt>
              <dd className="font-mono text-slate-700">
                {displayValue(shipment.recipientPhone)}
              </dd>
            </div>
            <div>
              <dt className="text-slate-400 font-medium mb-0.5 flex items-center gap-1">
                <Mail className="w-3 h-3 text-slate-400" />
                <span>Email</span>
              </dt>
              <dd className="text-slate-700 break-all">
                {displayValue(shipment.recipientEmail)}
              </dd>
            </div>
          </dl>
        </div>
      </div>

      {/* 3. SHIPMENT & ROUTING SPECIFICATIONS */}
      <div className="bg-white rounded-2xl p-6 sm:p-8 shadow-sm border border-slate-200">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-4 mb-6 border-b border-slate-100 gap-2">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-blue-50 text-[#2563EB] border border-blue-100 flex items-center justify-center shrink-0">
              <FileText className="w-4 h-4" />
            </div>
            <div>
              <span className="text-[11px] uppercase font-bold tracking-wider text-slate-400 block">
                Technical Manifest Record
              </span>
              <h4 className="font-display font-bold text-lg text-[#0F172A]">
                Shipment &amp; Routing Specifications
              </h4>
            </div>
          </div>

          <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 bg-slate-50 border border-slate-200 px-3 py-1.5 rounded-lg">
            <ModeIcon type={shipment.type} />
            <span>{shipment.transportMode || `${shipment.type} Freight`}</span>
          </div>
        </div>

        <dl className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="p-3.5 rounded-xl bg-slate-50/80 border border-slate-200/80">
            <dt className="text-[11px] font-medium text-slate-500">Tracking ID</dt>
            <dd className="mt-1 font-mono font-bold text-sm text-[#0F172A]">{shipment.id}</dd>
          </div>

          <div className="p-3.5 rounded-xl bg-slate-50/80 border border-slate-200/80">
            <dt className="text-[11px] font-medium text-slate-500">Shipment Mode</dt>
            <dd className="mt-1 font-semibold text-sm text-[#0F172A] flex items-center gap-1.5">
              <ModeIcon type={shipment.type} />
              <span>{shipment.type}</span>
              {shipment.transportMode && shipment.transportMode !== shipment.type && (
                <span className="text-xs font-normal text-slate-500">
                  ({shipment.transportMode})
                </span>
              )}
            </dd>
          </div>

          <div className="p-3.5 rounded-xl bg-slate-50/80 border border-slate-200/80">
            <dt className="text-[11px] font-medium text-slate-500">Current Status</dt>
            <dd className="mt-1">
              <span
                className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-bold border ${getStatusBadgeClasses(
                  shipment.status
                )}`}
              >
                {shipment.status}
              </span>
            </dd>
          </div>

          <div className="p-3.5 rounded-xl bg-slate-50/80 border border-slate-200/80">
            <dt className="text-[11px] font-medium text-slate-500">Carrier / Reference No.</dt>
            <dd className="mt-1 font-semibold text-xs text-[#0F172A]">
              {displayValue(shipment.carrier)}
            </dd>
            <dd className="mt-0.5 font-mono text-[11px] text-slate-500 truncate">
              {shipment.referenceNo
                ? `Ref: ${shipment.referenceNo}`
                : displayValue(shipment.conveyance)}
            </dd>
          </div>

          <div className="p-3.5 rounded-xl bg-slate-50/80 border border-slate-200/80">
            <dt className="text-[11px] font-medium text-slate-500">Origin</dt>
            <dd className="mt-1 font-semibold text-xs text-[#0F172A]">
              {displayValue(shipment.origin.name)}
            </dd>
            <dd className="mt-0.5 text-[11px] text-slate-400">
              {shipment.origin.portCode} · {shipment.origin.country}
            </dd>
          </div>

          <div className="p-3.5 rounded-xl bg-slate-50/80 border border-slate-200/80">
            <dt className="text-[11px] font-medium text-slate-500">Destination</dt>
            <dd className="mt-1 font-semibold text-xs text-[#0F172A]">
              {displayValue(shipment.destination.name)}
            </dd>
            <dd className="mt-0.5 text-[11px] text-slate-400">
              {shipment.destination.portCode} · {shipment.destination.country}
            </dd>
          </div>

          <div className="p-3.5 rounded-xl bg-slate-50/80 border border-slate-200/80">
            <dt className="text-[11px] font-medium text-slate-500 flex items-center gap-1">
              <Calendar className="w-3 h-3 text-slate-400" />
              <span>Pickup / Departure Date &amp; Time</span>
            </dt>
            <dd className="mt-1 font-mono font-semibold text-xs text-[#0F172A]">
              {departureDisplay}
            </dd>
          </div>

          <div className="p-3.5 rounded-xl bg-slate-50/80 border border-slate-200/80">
            <dt className="text-[11px] font-medium text-slate-500 flex items-center gap-1">
              <Calendar className="w-3 h-3 text-[#2563EB]" />
              <span>Expected Delivery / ETA</span>
            </dt>
            <dd className="mt-1 font-mono font-semibold text-xs text-[#2563EB]">{etaDisplay}</dd>
          </div>

          <div className="p-3.5 rounded-xl bg-slate-50/80 border border-slate-200/80">
            <dt className="text-[11px] font-medium text-slate-500 flex items-center gap-1">
              <Package className="w-3 h-3 text-slate-400" />
              <span>Quantity / Pieces</span>
            </dt>
            <dd className="mt-1 font-mono font-semibold text-xs text-[#0F172A]">
              {displayValue(shipment.quantity ?? shipment.pieces)}
            </dd>
          </div>

          <div className="p-3.5 rounded-xl bg-slate-50/80 border border-slate-200/80">
            <dt className="text-[11px] font-medium text-slate-500 flex items-center gap-1">
              <Scale className="w-3 h-3 text-slate-400" />
              <span>Weight / Volumetric Info</span>
            </dt>
            <dd className="mt-1 font-mono font-semibold text-xs text-[#0F172A]">
              {displayValue(shipment.weight)}
            </dd>
            <dd className="mt-0.5 font-mono text-[11px] text-slate-500">
              {volumetricDetails || 'Dimensions: —'}
            </dd>
          </div>

          <div className="p-3.5 rounded-xl bg-slate-50/80 border border-slate-200/80">
            <dt className="text-[11px] font-medium text-slate-500 flex items-center gap-1">
              <CreditCard className="w-3 h-3 text-slate-400" />
              <span>Payment Mode</span>
            </dt>
            <dd className="mt-1 font-semibold text-xs text-[#0F172A]">
              {displayValue(shipment.paymentMode)}
            </dd>
          </div>

          <div className="p-3.5 rounded-xl bg-slate-50/80 border border-slate-200/80">
            <dt className="text-[11px] font-medium text-slate-500">Conveyance / Vessel / Flight</dt>
            <dd className="mt-1 font-mono font-semibold text-xs text-[#0F172A]">
              {displayValue(shipment.conveyance)}
            </dd>
          </div>

          <div className="sm:col-span-2 p-3.5 rounded-xl bg-slate-50/80 border border-slate-200/80">
            <dt className="text-[11px] font-medium text-slate-500">Cargo / Product Description</dt>
            <dd className="mt-1 text-xs text-slate-700 leading-relaxed">
              {displayValue(shipment.description)}
            </dd>
          </div>

          <div className="sm:col-span-2 p-3.5 rounded-xl bg-slate-50/80 border border-slate-200/80">
            <dt className="text-[11px] font-medium text-slate-500">Remarks / Comments</dt>
            <dd className="mt-1 text-xs text-slate-700 leading-relaxed">
              {displayValue(shipment.remarks)}
            </dd>
          </div>
        </dl>
      </div>

      {/* 4. PACKAGE / CARGO BREAKDOWN TABLE */}
      <div className="bg-white rounded-2xl p-6 sm:p-8 shadow-sm border border-slate-200">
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
            {packageRows.length} {packageRows.length === 1 ? 'Line Item' : 'Line Items'}
          </span>
        </div>

        <div className="overflow-x-auto rounded-xl border border-slate-200">
          <table className="w-full text-left border-collapse min-w-[600px]">
            <thead>
              <tr className="bg-[#0F172A] text-white text-[11px] uppercase tracking-wider">
                <th className="py-3 px-4 font-semibold">#</th>
                <th className="py-3 px-4 font-semibold">Cargo / Product Description</th>
                <th className="py-3 px-4 font-semibold">Packaging Type</th>
                <th className="py-3 px-4 font-semibold text-right">Quantity</th>
                <th className="py-3 px-4 font-semibold text-right">Dimensions / Vol.</th>
                <th className="py-3 px-4 font-semibold text-right">Weight</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 text-xs">
              {packageRows.map((item, idx) => (
                <tr key={item.id ?? idx} className="hover:bg-slate-50/80 transition-colors">
                  <td className="py-3.5 px-4 font-mono text-slate-500 font-semibold">
                    {String(idx + 1).padStart(2, '0')}
                  </td>
                  <td className="py-3.5 px-4 text-[#0F172A] font-medium">
                    {displayValue(item.description)}
                    {item.reference && (
                      <span className="block font-mono text-[11px] text-slate-400 mt-0.5">
                        Ref: {item.reference}
                      </span>
                    )}
                  </td>
                  <td className="py-3.5 px-4 text-slate-600">
                    {displayValue(item.packageType)}
                  </td>
                  <td className="py-3.5 px-4 text-right font-mono font-semibold text-[#0F172A]">
                    {displayValue(item.quantity)}
                  </td>
                  <td className="py-3.5 px-4 text-right font-mono text-slate-600">
                    {displayValue(item.dimensions || item.volume)}
                  </td>
                  <td className="py-3.5 px-4 text-right font-mono font-bold text-[#0F172A]">
                    {displayValue(item.weight)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
