export function propertyCoordinates(property, listing) {
  const fields = listing?.fields || {};
  const values = [fields.latitude, fields.longitude];
  if (values.some((value) => value === null || value === undefined || String(value).trim() === "")) return null;
  const [lat, lng] = values.map(Number);
  return Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180 ? [lat, lng] : null;
}

export function filterProperties(properties, { query = "", status = "all", minPrice = "", maxPrice = "", beds = "", sort = "recent" } = {}) {
  const terms = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const matches = properties.filter((property) => {
    const text = `${property.address || ""} ${property.city || ""} ${property.notes || ""}`.toLowerCase();
    return terms.every((term) => text.includes(term)) &&
      (status === "all" || property.status === status || (status === "tours" && ["touring", "toured"].includes(property.status)) || (status === "offers" && ["offer made", "under contract"].includes(property.status))) &&
      (minPrice === "" || Number(property.price) >= Number(minPrice)) &&
      (maxPrice === "" || (Number(property.price) > 0 && Number(property.price) <= Number(maxPrice))) &&
      (beds === "" || Number(property.beds) >= Number(beds));
  });
  if (sort === "price-low") return matches.toSorted((a, b) => (Number(a.price) || Infinity) - (Number(b.price) || Infinity));
  if (sort === "price-high") return matches.toSorted((a, b) => Number(b.price || 0) - Number(a.price || 0));
  if (sort === "address") return matches.toSorted((a, b) => String(a.address).localeCompare(String(b.address)));
  return matches;
}

export function appleMapsUrl(property, listing, directions = false) {
  const coordinates = propertyCoordinates(property, listing);
  const address = [property.address, property.city].filter(Boolean).join(", ");
  const params = new URLSearchParams(directions ? { daddr: coordinates ? coordinates.join(",") : address, dirflg: "d" } : { q: address });
  if (coordinates && !directions) params.set("ll", coordinates.join(","));
  return `https://maps.apple.com/?${params}`;
}

/** A display projection only; never mutate tracked state or captured evidence. */
export function applyObservedPrices(properties, quotes = {}) {
  return properties.map(property => {
    const quote = quotes?.[property.id];
    if (!quote || typeof quote !== 'object') return property;
    const at = Date.parse(quote.observed_at);
    const manual = Date.parse(property.priceUpdatedAt);
    if (!Number.isFinite(at) || (Number.isFinite(manual) && at <= manual)) return property;
    if (quote.conflict === true) return {...property, priceObservation: {conflict:true, observed_at:quote.observed_at}};
    if (typeof quote.price !== 'number' || !Number.isFinite(quote.price) || quote.price <= 0 || quote.price > 1e10 || typeof quote.source !== 'string' || !quote.source) return property;
    return {...property, price:quote.price, priceObservation:{source:quote.source, observed_at:quote.observed_at, conflict:false}};
  });
}
