# Faza 1: sažetak istraživanja i odluke

Pun izveštaj: dokument „FlightNetwork Explorer: Faza 1, istraživanje i predlog“ (14. 12. 2026).

## Odluke (potvrdio Goran, 14. 12. 2026)

| Tema | Odluka |
|---|---|
| 3D globus | Globe.gl (react-globe.gl), React + TypeScript + Vite |
| Sezonske linije | Prikazuju se sve |
| Povratna linija u drugom nivou | Sakriva se (npr. iz Dortmunda se ne prikazuje DTM→BEG) |
| Najavljene linije | Prikazuju se |
| Otkazane linije | Izostavljaju se kada je otkazivanje potvrđeno (vidi `data/manual/overrides.json`) |
| Jezik | Samo engleski (izmena 15. 12. 2026; ranije srpski uz izbor engleskog) |
| Hostovanje | GitHub Pages; push radi autor preko GitHub Desktop |

## Izvori podataka

| Izvor | Upotreba | Licenca / uslovi |
|---|---|---|
| Snimak Wizz Air mape mreže (`be.wizzair.com/.../Api/asset/map`) | linije | Uslovi korišćenja Wizz Air sajta zabranjuju automatsko preuzimanje i ponovnu upotrebu podataka ([PDF, odeljci 3 i 4](https://wizzair.com/cms/api/docs/default-source/downloadable-documents/website_terms_and_conditions_de_4a3bca35-bc8c-4a18-a2c3-816d1252fe9b.pdf)). Pravo javnog objavljivanja nije potvrđeno. Sirovi fajl se ne objavljuje. |
| [OurAirports](https://ourairports.com/data/) | ICAO, naziv, grad, koordinate | javni domen |
| [airportsdata](https://pypi.org/project/airportsdata/) | vremenska zona | MIT |
| [Wikipedia](https://en.wikipedia.org/wiki/Beograd_Airport) | ručna provera | CC BY-SA 4.0 |
| [EX-YU Aviation](https://www.exyuaviation.com/2026/01/wizz-handles-16-million-passengers-on.html) | ručna provera | novinski članak |

Odbačeno: OpenFlights (linije zastarele od juna 2014), FlightsFrom (nekonzistentni podaci), komercijalni API servisi (trošak).

## Poznata ograničenja snimka od 14. 12. 2026

- Basel je upisan pod dva koda (BSL i MLH) sa istim linijama; spojeni su u MLH.
- 159 linija ima datum `1900-01-01`. Tumačimo ga kao „nema datuma u prodaji“ (pretpostavka). Status: `no_dates_on_sale`.
- Beograd–Friedrichshafen je izostavljen: Wikipedia navodi kraj 24. 10. 2026, a snimak nema datum.
- Niš–Bratislava nije u snimku, iako ju je EX-YU Aviation najavio za 2026. Nije dodata bez potvrde.
- Operater (W6, W9, W4) nije u snimku.
- Wizz kod ALY (Aleksandrija) odgovara aerodromu Borg El Arab (OurAirports HBE).

## Tehnologije

- Globus: [Globe.gl](https://github.com/vasturiano/globe.gl) (MIT): `arcsData`, `onArcClick`, `arcDashAnimateTime`, `pointOfView`.
- Geokodiranje: [Nominatim](https://operations.osmfoundation.org/policies/nominatim/): najviše 1 zahtev u sekundi, bez autocomplete-a, sa atribucijom i keširanjem.
- Udaljenost: [geographiclib-geodesic](https://www.npmjs.com/package/geographiclib-geodesic) (MIT), WGS 84.
- Podloga: [Natural Earth](https://www.naturalearthdata.com/about/) (javni domen) i/ili [NASA](https://earthobservatory.nasa.gov/ImageUse).

## Pretraga mesta (Faza 5)

- Servis: Nominatim (`nominatim.openstreetmap.org/search`, `format=jsonv2`, `addressdetails=1`, `limit=8`).
- Pretraga se šalje samo na Enter ili dugme „Traži“ (autocomplete je zabranjen pravilima Nominatim-a).
- Najviše 1 zahtev u sekundi (red čekanja u pregledaču), rezultati se keširaju u `localStorage` (do 100 upita).
- Atribucija „© OpenStreetMap contributors“ je u listi rezultata i u panelu.
- Iz pregledača nije moguće postaviti `User-Agent`; Nominatim prihvata `Referer`, koji pregledač šalje automatski.
- Ako aplikacija dobije veći saobraćaj, geokoder se menja u `src/geo/geocoder.ts` (npr. sopstveni Photon server).
- Udaljenost: `geographiclib-geodesic`, elipsoid WGS 84. Provereno: Beograd–Dortmund 1.200,0 km, isto kao Python `geographiclib`.

## Veze do traženog mesta (zahtev 15. 12. 2026, proširenje specifikacije)

Specifikacija (odeljak 6) prvobitno je isključivala automatsko traženje veza. Na zahtev autora dodato je:

- Za traženo mesto pronalazi se **jedan** najbliži aerodrom Wizz mreže (geodetski), u koji stiže bar jedna linija.
- Od izabranog polaznog aerodroma (BEG ili INI) traži se veza sa **najmanje letova** (pretraga u širinu po usmerenom grafu), najviše 3 leta. Među vezama sa istim brojem letova bira se ona sa najmanjim zbirom geodetskih dužina linija.
- Pokrivenost (podaci od 14. 12. 2026): iz Beograda je do 3 leta dostižno svih 190 aerodroma, iz Niša 184 od 190 (svih 190 do 4 leta).
- Izvodljivost presedanja (vreme, karte, tranzit) se ne proverava; to piše u aplikaciji.
- Parametri su u `web/src/network/routing.ts` (`NEARBY_MAX`, `NEARBY_RADIUS_KM`, `DEFAULT_MAX_LEGS`).

## Putna ruta od aerodroma do mesta (zahtev 15. 12. 2026, proširenje specifikacije)

- Servis: javni OSRM koji drži FOSSGIS, `https://routing.openstreetmap.de/routed-car/route/v1/driving/{lon,lat};{lon,lat}`.
  Bez API ključa. Provereno 15. 12. 2026: odgovor `code: "Ok"`, zaglavlje `access-control-allow-origin: *` (radi iz browsera).
- Pravila (https://routing.openstreetmap.de/about.html): atribucija i link "fix the map", ispravan user agent/referrer
  (browser ih šalje sam), najviše 1 zahtev u sekundi, bez masovnog korišćenja. Podaci se osvežavaju otprilike na dva dana.
- Aplikacija šalje jedan zahtev po izboru (aerodrom, mesto), red čekanja ≥ 1,1 s, keš u memoriji i localStorage (50 ruta).
- Ruta se ne traži ako je vazdušna udaljenost aerodrom–mesto veća od 1.500 km (`ROAD_MAX_AIR_KM`).
- Servis je demo bez garancije. Ako ne odgovori (greška, isteklo 12 s) ili nema rute (`NoRoute`, npr. ostrvo),
  prikazuje se vazdušna linija i kratka napomena.
- Vreme vožnje je procena OSRM profila za automobil, bez saobraćaja i pauza.
- OpenRouteService i GraphHopper odbačeni: traže API ključ koji bi bio javan u kodu stranice (GraphHopper besplatan plan:
  500 kredita dnevno, samo nekomercijalno; ORS trenutnu besplatnu kvotu nisam uspeo da potvrdim).

## Izmene izgleda (15. 12. 2026)

- Interfejs samo na engleskom, bez prekidača jezika.
- Pin traženog mesta je crven (#ff3b4e) i veći (30 × 40 px); oznaka km stoji ispod pina.
- Početni kadar se računa iz položaja polaznog aerodroma i svih direktnih destinacija (`globe/camera.ts`),
  uzimajući u obzir panel desno (desktop) i gornju traku (telefon).
- Posle pretrage kamera zumira na izabranu vezu (aerodromi na putanji + pin).
- Napomena, izvori i atribucija su pod "Info" (sklopivo). Kratka linija "© OpenStreetMap contributors" ostaje
  uvek vidljiva, jer OSMF smernice traže da atribucija bude vidljiva bez klika
  (https://osmfoundation.org/wiki/Attribution).
