// Captured evidence may outlive a property removed from the tracking list.
export function trackedListingRecords(properties, records) {
  const trackedIds = new Set(properties.map((property) => property.listingId).filter(Boolean));
  return records.filter((record) => trackedIds.has(record.listing_id));
}
