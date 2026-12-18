import assert from "node:assert/strict";
import test from "node:test";
import { appleMapsUrl, applyObservedPrices, filterProperties, propertyCoordinates } from "./property_workspace_logic.mjs";

const homes = [
  { id: "a", address: "Preview Home A", city: "Richardson TX", price: 390000, beds: 3, status: "watching", notes: "Fenced yard" },
  { id: "b", address: "Preview Home B", city: "Garland TX", price: 350000, beds: 4, status: "toured" },
  { id: "c", address: "Preview Home C", city: "Richardson TX", price: "", beds: 2, status: "under contract" },
];
test("search combines address, city and notes without exposing unmatched properties", () => {
  assert.deepEqual(filterProperties(homes, { query: "richardson fenced" }).map((p) => p.id), ["a"]);
});
test("price and bedroom filters work together and reject missing prices", () => {
  assert.deepEqual(filterProperties(homes, { minPrice: "300000", maxPrice: "375000", beds: "3" }).map((p) => p.id), ["b"]);
});
test("tour and offer groups include their relevant tracked states", () => {
  assert.deepEqual(filterProperties(homes, { status: "tours" }).map((p) => p.id), ["b"]);
  assert.deepEqual(filterProperties(homes, { status: "offers" }).map((p) => p.id), ["c"]);
});
test("sorting is stable for the source list and missing prices sort last", () => {
  assert.deepEqual(filterProperties(homes, { sort: "price-low" }).map((p) => p.id), ["b", "a", "c"]);
  assert.deepEqual(homes.map((p) => p.id), ["a", "b", "c"]);
});
test("missing or invalid coordinates never become a map pin at zero", () => {
  for (const fields of [{}, { latitude: null, longitude: null }, { latitude: "", longitude: "" }, { latitude: 100, longitude: -96 }]) assert.equal(propertyCoordinates(homes[0], { fields }), null);
  assert.deepEqual(propertyCoordinates(homes[0], { fields: { latitude: "32.95", longitude: "-96.73" } }), [32.95, -96.73]);
});
test("Apple Maps links encode the chosen property's destination only", () => {
  const link = new URL(appleMapsUrl(homes[0], null, true));
  assert.equal(link.origin, "https://maps.apple.com");
  assert.equal(link.searchParams.get("daddr"), "Preview Home A, Richardson TX");
  assert.equal(link.searchParams.get("dirflg"), "d");
});

test("source price updates filters and sort using the same immutable view as pins and cards", () => {
  const original=structuredClone(homes);
  const projected=applyObservedPrices(homes,{a:{price:300000,source:'redfin',observed_at:'2026-10-18T20:00:00Z'}});
  assert.equal(projected[0].price,300000);
  assert.deepEqual(filterProperties(projected,{maxPrice:320000}).map(p=>p.id),['a']);
  assert.equal(filterProperties(projected,{sort:'price-low'})[0].id,'a');
  assert.deepEqual(homes,original);
});
test("manual edits win against old observations and later source prices can update again",()=>{
  const home={...homes[0],price:320000,priceUpdatedAt:'2026-10-18T20:00:00Z'};
  assert.equal(applyObservedPrices([home],{a:{price:300000,source:'redfin',observed_at:'2026-10-18T19:00:00Z'}})[0].price,320000);
  assert.equal(applyObservedPrices([home],{a:{price:310000,source:'redfin',observed_at:'2026-10-18T21:00:00Z'}})[0].price,310000);
});
test("conflicting newest sources keep the saved price and an explicit warning",()=>{
  const result=applyObservedPrices(homes,{a:{price:null,conflict:true,observed_at:'2026-10-18T20:00:00Z'}});
  assert.equal(result[0].price,homes[0].price);assert.equal(result[0].priceObservation.conflict,true);
});
test("missing malformed and unrelated observations cannot change tracked prices",()=>{
  for(const price of [0,-1,null,'390000',Infinity,NaN]){
    assert.equal(applyObservedPrices(homes,{a:{price,source:'redfin',observed_at:'2026-10-18T20:00:00Z'}})[0],homes[0]);
  }
  assert.equal(applyObservedPrices(homes,{a:{price:100000,source:'redfin',observed_at:'invalid'}})[0],homes[0]);
  assert.equal(applyObservedPrices(homes,{untracked:{price:100000,source:'redfin',observed_at:'2026-10-18T20:00:00Z'}})[0],homes[0]);
});
