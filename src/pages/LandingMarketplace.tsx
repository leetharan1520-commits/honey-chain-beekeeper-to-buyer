import { useEffect, useState } from 'react';
import { ArrowRight, QrCode, Search, ShoppingBag, Sprout } from 'lucide-react';
import { t } from '../../shared/i18n';
import type { MarketplaceListing, PurchaseOrder } from '../../shared/types';
import { useApp } from '../context/AppContext';
import { DemoDataTag, VerificationBadge } from '../components/VerificationBadge';

export function LandingMarketplace() {
  const {
    lang,
    navigate,
    listings,
    loadingListings,
    user,
    token,
    apiFetch,
    demoSignIn,
    setAuthModalOpen,
    refreshListings,
  } = useApp();

  const [lookupToken, setLookupToken] = useState('demo-sat-2026-a1');
  const [selectedListing, setSelectedListing] = useState<MarketplaceListing | null>(null);
  const [reqKg, setReqKg] = useState('2');
  const [offerPrice, setOfferPrice] = useState('');
  const [deliveryArea, setDeliveryArea] = useState('');
  const [buyerNote, setBuyerNote] = useState('');
  const [orderNotice, setOrderNotice] = useState<string | null>(null);
  const [orderError, setOrderError] = useState<string | null>(null);
  const [myOrders, setMyOrders] = useState<PurchaseOrder[]>([]);
  const [areaFilter, setAreaFilter] = useState('');
  const [verifiedOnly, setVerifiedOnly] = useState(false);

  useEffect(() => {
    if (token && user) {
      apiFetch<{ orders: PurchaseOrder[] }>('/api/orders/mine')
        .then((res) => setMyOrders(res.orders))
        .catch(() => setMyOrders([]));
    } else {
      setMyOrders([]);
    }
  }, [token, user, apiFetch]);

  const handleOpenPassport = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = lookupToken.trim().replace(/^.*\/trace\//, '');
    if (cleaned) {
      navigate(`/trace/${encodeURIComponent(cleaned)}`);
    }
  };

  const handleStartBeekeeper = async () => {
    if (!user || user.role === 'buyer') {
      await demoSignIn('bk-karthik');
    }
    navigate('/workspace');
  };

  const handleOpenOrderForm = (listing: MarketplaceListing) => {
    setSelectedListing(listing);
    setOfferPrice(String(listing.askingPriceInrPerKg));
    setDeliveryArea(user?.district || '');
    setOrderError(null);
    setOrderNotice(null);
  };

  const handleSubmitOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedListing) return;
    setOrderError(null);
    setOrderNotice(null);
    try {
      const res = await apiFetch<{ order: PurchaseOrder }>('/api/orders', {
        method: 'POST',
        body: JSON.stringify({
          listingId: selectedListing.id,
          requestedKg: Number(reqKg),
          offerPriceInrPerKg: Number(offerPrice),
          deliveryArea,
          buyerNote,
        }),
      });
      setOrderNotice(
        `Purchase request ${res.order.id} sent to ${selectedListing.beekeeperDisplayName}. Payment gateway is not configured; arrange settlement directly once accepted.`
      );
      setMyOrders((prev) => [res.order, ...prev]);
      setSelectedListing(null);
      await refreshListings();
    } catch (err) {
      setOrderError(err instanceof Error ? err.message : 'Failed to submit purchase request');
    }
  };

  const filteredListings = listings.filter((l) => {
    if (verifiedOnly && !l.labVerified && !l.coordinatorVerified) return false;
    if (areaFilter.trim()) {
      const q = areaFilter.toLowerCase();
      return (
        l.publicOriginArea.toLowerCase().includes(q) ||
        l.title.toLowerCase().includes(q) ||
        l.floralSourceReported.toLowerCase().includes(q)
      );
    }
    return true;
  });

  return (
    <main className="max-w-7xl mx-auto px-4 sm:px-6 py-8 sm:py-12 space-y-12">
      {/* Editorial Hero + Dual-Role Entry Point */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
        <div className="lg:col-span-6 flex flex-col justify-between space-y-6 py-2">
          <div className="space-y-4">
            <p className="text-xs font-semibold tracking-wide text-[#92400E]">
              {t(lang, 'heroKicker')}
            </p>
            <h1 className="font-display text-3xl sm:text-5xl font-bold tracking-tight text-[#1C1917] leading-[1.1]">
              {t(lang, 'heroTitle')}
            </h1>
            <p className="text-base text-[#57534E] leading-relaxed max-w-xl">
              {t(lang, 'heroSubtitle')}
            </p>
          </div>

          {/* Primary Two-Role Entry Controls */}
          <div className="flex flex-col sm:flex-row gap-3">
            <button
              type="button"
              onClick={handleStartBeekeeper}
              className="px-5 py-3 rounded-lg bg-[#B45309] hover:bg-[#92400E] text-white font-semibold text-sm flex items-center justify-center gap-2 transition-colors min-h-[44px]"
            >
              <Sprout className="w-4 h-4 shrink-0" />
              <span>{t(lang, 'enterBeekeeper')}</span>
            </button>
            <a
              href="#marketplace-listings"
              className="px-5 py-3 rounded-lg border border-[#D6D3CD] bg-white hover:bg-[#F3F1EC] text-[#1C1917] font-semibold text-sm flex items-center justify-center gap-2 transition-colors min-h-[44px]"
            >
              <ShoppingBag className="w-4 h-4 shrink-0" />
              <span>{t(lang, 'browseHoney')}</span>
            </a>
          </div>

          {/* Public QR Passport Quick Lookup (Works without login) */}
          <form onSubmit={handleOpenPassport} className="pt-2 space-y-2">
            <label htmlFor="qr-token-lookup" className="block text-xs font-semibold text-[#1C1917]">
              Scan or enter a jar QR token (public, no account required)
            </label>
            <div className="flex flex-col sm:flex-row gap-2">
              <div className="relative flex-1">
                <QrCode className="w-4 h-4 text-[#57534E] absolute left-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
                <input
                  id="qr-token-lookup"
                  type="text"
                  value={lookupToken}
                  onChange={(e) => setLookupToken(e.target.value)}
                  placeholder={t(lang, 'scanLookupPlaceholder')}
                  className="w-full pl-9 pr-3 py-2.5 text-sm bg-white border border-[#D6D3CD] rounded-lg font-mono"
                />
              </div>
              <button
                type="submit"
                className="px-4 py-2.5 rounded-lg bg-[#1C1917] hover:bg-[#44403C] text-white text-sm font-medium whitespace-nowrap min-h-[44px]"
              >
                {t(lang, 'openPassport')}
              </button>
            </div>
            <div className="flex flex-wrap items-center gap-3 text-xs text-[#57534E]">
              <span>Demo jar tokens:</span>
              <button
                type="button"
                onClick={() => navigate('/trace/demo-sat-2026-a1')}
                className="font-mono underline text-[#92400E] hover:text-[#1C1917]"
              >
                demo-sat-2026-a1
              </button>
              <span aria-hidden="true">·</span>
              <button
                type="button"
                onClick={() => navigate('/trace/demo-kol-2026-b2')}
                className="font-mono underline text-[#92400E] hover:text-[#1C1917]"
              >
                demo-kol-2026-b2
              </button>
            </div>
          </form>
        </div>

        <div className="lg:col-span-6">
          <div className="relative h-72 sm:h-96 lg:h-full min-h-[320px] rounded-xl overflow-hidden border border-[#E6E2D8] bg-[#E6E2D8]">
            <img
              src="/src/assets/images/hero_apiary_harvest_1796025239982.jpg"
              alt="Small-scale wooden beehive apiary nestled among flowering neem and wildflowers at morning golden hour"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
            <div className="absolute inset-x-0 bottom-0 p-5 bg-gradient-to-t from-black/85 via-black/55 to-transparent text-white">
              <p className="text-xs font-medium text-amber-200">Evidence-first traceability</p>
              <p className="text-sm mt-1">
                {t(lang, 'qrDisclaimer')}
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Honest Attribution Strip */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 border-y border-[#E6E2D8] py-6">
        {[
          {
            title: 'Beekeeper-entered',
            desc: 'Manual hive counts, floral reports, frame maturity checks, and seller asking prices.',
          },
          {
            title: 'Device measured',
            desc: 'Timestamped platform load-cell scale & refractometer readings; stale sensors flagged.',
          },
          {
            title: 'Coordinator-verified',
            desc: 'Cluster origin area, beekeeper registration, and validated packer licence checks.',
          },
          {
            title: 'Lab-verified',
            desc: 'Laboratory report numbers & parameters marked verified only after coordinator review.',
          },
        ].map((item) => (
          <div key={item.title} className="space-y-1">
            <h2 className="text-sm font-semibold text-[#1C1917]">{item.title}</h2>
            <p className="text-xs text-[#57534E] leading-relaxed">{item.desc}</p>
          </div>
        ))}
      </section>

      {/* Marketplace Listings */}
      <section id="marketplace-listings" className="space-y-6">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div>
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#1C1917]">
              Available Honey Listings
            </h2>
            <p className="text-sm text-[#57534E] mt-1">
              All prices are seller-entered. No live market rate feed or online payment gateway is active.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="relative">
              <Search className="w-4 h-4 text-[#57534E] absolute left-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
              <input
                type="text"
                value={areaFilter}
                onChange={(e) => setAreaFilter(e.target.value)}
                placeholder="Filter by cluster or flora"
                aria-label="Filter listings by cluster or flora"
                className="pl-9 pr-3 py-2 text-sm bg-white border border-[#E6E2D8] rounded-lg min-h-[40px]"
              />
            </div>
            <label className="flex items-center gap-2 text-xs font-medium text-[#1C1917] cursor-pointer">
              <input
                type="checkbox"
                checked={verifiedOnly}
                onChange={(e) => setVerifiedOnly(e.target.checked)}
                className="w-4 h-4 accent-[#B45309]"
              />
              <span>Verified evidence only</span>
            </label>
          </div>
        </div>

        {orderNotice && (
          <div className="p-4 rounded-lg bg-[#F0FDF4] border border-[#BBF7D0] text-sm text-[#15803D]">
            {orderNotice}
          </div>
        )}

        {loadingListings ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {[0, 1].map((idx) => (
              <div key={idx} className="h-56 rounded-xl border border-[#E6E2D8] bg-white animate-pulse" />
            ))}
          </div>
        ) : filteredListings.length === 0 ? (
          <div className="p-8 rounded-xl border border-[#E6E2D8] bg-white text-center space-y-2">
            <p className="text-sm font-medium text-[#1C1917]">No active listings match your filter.</p>
            <button
              type="button"
              onClick={() => {
                setAreaFilter('');
                setVerifiedOnly(false);
              }}
              className="text-xs font-semibold text-[#B45309] underline"
            >
              Reset filters
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {filteredListings.map((listing) => (
              <article
                key={listing.id}
                className="bg-white border border-[#E6E2D8] rounded-xl overflow-hidden flex flex-col sm:flex-row"
              >
                <div className="sm:w-48 h-48 sm:h-auto shrink-0 bg-[#F3F1EC]">
                  <img
                    src={listing.imageUrl || '/src/assets/images/honey_jar_wildflower_1796025239986.jpg'}
                    alt={`${listing.title} jar from ${listing.publicOriginArea}`}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="p-5 flex-1 flex flex-col justify-between space-y-4">
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-xs text-[#57534E]">{listing.batchCode}</span>
                      {listing.isDemoData && <DemoDataTag />}
                    </div>
                    <h3 className="font-display text-lg font-bold text-[#1C1917]">{listing.title}</h3>
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#57534E]">
                      <span>{listing.publicOriginArea}</span>
                      <span aria-hidden="true">·</span>
                      <span>{listing.packSizeLabel}</span>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums font-medium text-[#1C1917]">
                        {listing.availableQuantityKg} kg available
                      </span>
                    </div>
                    <div className="pt-1 flex flex-wrap items-center gap-3">
                      <VerificationBadge level={listing.floralSourceStatus} />
                      {listing.coordinatorVerified && <VerificationBadge level="coordinator-verified" />}
                      {listing.labVerified && <VerificationBadge level="lab-verified" />}
                    </div>
                    <ul className="text-xs text-[#57534E] space-y-0.5 pt-1">
                      {listing.evidenceSummary.map((line) => (
                        <li key={line}>• {line}</li>
                      ))}
                    </ul>
                  </div>

                  <div className="pt-3 border-t border-[#E6E2D8] flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <div className="text-lg font-bold text-[#1C1917] tabular-nums">
                        ₹{listing.askingPriceInrPerKg}/kg
                      </div>
                      <div className="text-[11px] text-[#57534E]">{t(lang, 'sellerPriceLabel')}</div>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => navigate(`/trace/${listing.publicToken}`)}
                        className="px-3 py-2 text-xs font-semibold rounded-lg border border-[#D6D3CD] text-[#1C1917] hover:bg-[#F3F1EC] min-h-[40px]"
                      >
                        View QR Passport
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          if (!user) {
                            setAuthModalOpen(true);
                          } else {
                            handleOpenOrderForm(listing);
                          }
                        }}
                        className="px-3.5 py-2 text-xs font-semibold rounded-lg bg-[#B45309] hover:bg-[#92400E] text-white min-h-[40px] flex items-center gap-1"
                      >
                        <span>{user ? 'Request Purchase' : 'Sign In to Buy'}</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      {/* Buyer Order Status History */}
      {myOrders.length > 0 && (
        <section className="space-y-4 border-t border-[#E6E2D8] pt-8">
          <h2 className="font-display text-xl font-bold text-[#1C1917]">Your Purchase Requests</h2>
          <div className="overflow-x-auto bg-white border border-[#E6E2D8] rounded-xl">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#F3F1EC] text-[#57534E]">
                <tr>
                  <th className="py-3 px-4 font-semibold">Order ID</th>
                  <th className="py-3 px-4 font-semibold">Quantity</th>
                  <th className="py-3 px-4 font-semibold">Offer Price</th>
                  <th className="py-3 px-4 font-semibold">Delivery Area</th>
                  <th className="py-3 px-4 font-semibold">Status</th>
                  <th className="py-3 px-4 font-semibold">Payment Gateway</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E6E2D8]">
                {myOrders.map((ord) => (
                  <tr key={ord.id}>
                    <td className="py-3 px-4 font-mono">{ord.id}</td>
                    <td className="py-3 px-4 tabular-nums">{ord.requestedKg} kg</td>
                    <td className="py-3 px-4 tabular-nums">₹{ord.offerPriceInrPerKg}/kg</td>
                    <td className="py-3 px-4">{ord.deliveryArea}</td>
                    <td className="py-3 px-4 font-semibold text-[#92400E] uppercase">{ord.status}</td>
                    <td className="py-3 px-4 text-[#57534E]">Not configured (manual offline settlement)</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Purchase Request Modal */}
      {selectedListing && (
        <div
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="order-modal-title"
        >
          <div className="bg-white border border-[#E6E2D8] rounded-xl max-w-md w-full p-6 space-y-4">
            <h3 id="order-modal-title" className="font-display text-lg font-bold text-[#1C1917]">
              Request Purchase · {selectedListing.title}
            </h3>
            <p className="text-xs text-[#57534E]">
              Payment gateway is not configured in this build. Submitting creates a purchase request for the beekeeper to accept and arrange direct delivery/payment.
            </p>
            {orderError && (
              <div className="p-3 rounded-lg bg-[#FEF2F2] border border-[#FECACA] text-xs text-[#B91C1C]">
                {orderError}
              </div>
            )}
            <form onSubmit={handleSubmitOrder} className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="ord-kg" className="block text-xs font-medium mb-1">
                    Quantity (kg, max {selectedListing.availableQuantityKg})
                  </label>
                  <input
                    id="ord-kg"
                    type="number"
                    step="0.5"
                    min="0.5"
                    max={selectedListing.availableQuantityKg}
                    required
                    value={reqKg}
                    onChange={(e) => setReqKg(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-[#E6E2D8] rounded-lg tabular-nums"
                  />
                </div>
                <div>
                  <label htmlFor="ord-price" className="block text-xs font-medium mb-1">
                    Offer Price (₹/kg)
                  </label>
                  <input
                    id="ord-price"
                    type="number"
                    min="1"
                    required
                    value={offerPrice}
                    onChange={(e) => setOfferPrice(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-[#E6E2D8] rounded-lg tabular-nums"
                  />
                </div>
              </div>
              <div>
                <label htmlFor="ord-area" className="block text-xs font-medium mb-1">
                  Delivery / Pickup Area
                </label>
                <input
                  id="ord-area"
                  type="text"
                  required
                  value={deliveryArea}
                  onChange={(e) => setDeliveryArea(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-[#E6E2D8] rounded-lg"
                  placeholder="e.g. Coimbatore RS Puram"
                />
              </div>
              <div>
                <label htmlFor="ord-note" className="block text-xs font-medium mb-1">
                  Note for Beekeeper
                </label>
                <textarea
                  id="ord-note"
                  rows={2}
                  value={buyerNote}
                  onChange={(e) => setBuyerNote(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-[#E6E2D8] rounded-lg"
                  placeholder="Preferred jar size or delivery window"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setSelectedListing(null)}
                  className="px-4 py-2 text-xs font-semibold rounded-lg border border-[#E6E2D8]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-semibold rounded-lg bg-[#B45309] text-white hover:bg-[#92400E]"
                >
                  Send Request
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </main>
  );
}
