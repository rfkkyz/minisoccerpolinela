/**
 * Pricing Service - POLISOCCER
 * Server-authoritative calculation for 3-tier tariffs: UMUM, MAHASISWA, KARYAWAN
 * with Day (Pagi-Siang) vs Evening/Night (Sore-Malam) sessions and active Discounts.
 */

function getRawTariffPrice(field, tariffTier = 'umum', isNight = false) {
  const tier = String(tariffTier || 'umum').toLowerCase().trim();
  if (isNight) {
    if (tier === 'mahasiswa') {
      return Math.round(parseFloat(field?.price_mahasiswa_malam) || parseFloat(field?.price_mahasiswa) || 135000);
    }
    if (tier === 'karyawan') {
      return Math.round(parseFloat(field?.price_karyawan_malam) || parseFloat(field?.price_karyawan) || 160000);
    }
    return Math.round(parseFloat(field?.price_umum_malam) || parseFloat(field?.price_umum) || 200000);
  }

  if (tier === 'mahasiswa') {
    return Math.round(parseFloat(field?.price_mahasiswa) || 100000);
  }
  if (tier === 'karyawan') {
    return Math.round(parseFloat(field?.price_karyawan) || 120000);
  }
  return Math.round(parseFloat(field?.price_umum) || 150000);
}

function applyFieldDiscount(rawPrice, field) {
  const base = Math.max(0, Math.round(parseFloat(rawPrice) || 0));
  if (!field || !field.discount_active) {
    return {
      original_price: base,
      final_price: base,
      discount_saved: 0
    };
  }

  let finalPrice = base;
  const pct = Math.max(0, Math.min(95, parseInt(field.discount_percent, 10) || 0));
  const amt = Math.max(0, Math.round(parseFloat(field.discount_amount) || 0));

  if (pct > 0) {
    finalPrice = Math.round(finalPrice * (100 - pct) / 100);
  }
  if (amt > 0) {
    finalPrice = Math.max(0, finalPrice - amt);
  }

  return {
    original_price: base,
    final_price: finalPrice,
    discount_saved: Math.max(0, base - finalPrice)
  };
}

function getTariffPrice(field, tariffTier = 'umum', isNight = false) {
  const raw = getRawTariffPrice(field, tariffTier, isNight);
  const { final_price } = applyFieldDiscount(raw, field);
  return final_price;
}

function calculateTariffQuote({
  field = null,
  hours = null,
  pricePerHour,
  hoursCount = 1,
  paymentType = 'dp_50',
  tariffTier = 'umum',
  isNightSession = false
}) {
  const nightStartHour = parseInt(field?.night_start_hour, 10) || 15;
  let total = 0;
  let originalTotal = 0;
  let totalDiscount = 0;
  let count = Math.max(1, Math.min(3, parseInt(hoursCount, 10) || 1));
  let dayHoursCount = 0;
  let nightHoursCount = 0;

  if (field && Array.isArray(hours) && hours.length > 0) {
    count = hours.length;
    for (const h of hours) {
      const hr = parseInt(h, 10);
      const isNight = hr >= nightStartHour;
      if (isNight) nightHoursCount++;
      else dayHoursCount++;

      const raw = getRawTariffPrice(field, tariffTier, isNight);
      const disc = applyFieldDiscount(raw, field);
      originalTotal += disc.original_price;
      total += disc.final_price;
      totalDiscount += disc.discount_saved;
    }
  } else if (field) {
    const raw = getRawTariffPrice(field, tariffTier, isNightSession);
    const disc = applyFieldDiscount(raw, field);
    originalTotal = disc.original_price * count;
    total = disc.final_price * count;
    totalDiscount = disc.discount_saved * count;
    if (isNightSession) nightHoursCount = count;
    else dayHoursCount = count;
  } else {
    const hourly = Math.max(0, Math.round(parseFloat(pricePerHour) || 0));
    total = hourly * count;
    originalTotal = total;
    dayHoursCount = count;
  }

  const effectiveHourly = count > 0 ? Math.round(total / count) : 0;

  let payNow = total;
  let remaining = 0;

  if (paymentType === 'dp_50') {
    payNow = Math.round(total / 2);
    remaining = total - payNow;
  }

  return {
    tariff_tier: tariffTier,
    price_per_hour: effectiveHourly,
    hours_count: count,
    day_hours_count: dayHoursCount,
    night_hours_count: nightHoursCount,
    original_total: originalTotal,
    discount_saved: totalDiscount,
    total,
    pay_now: payNow,
    remaining
  };
}

module.exports = {
  getRawTariffPrice,
  applyFieldDiscount,
  getTariffPrice,
  calculateTariffQuote
};
