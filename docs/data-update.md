# Postupak ažuriranja podataka

## 1. Novi snimak mreže

Sačuvaj novi `wizzair_network.json` u `E:\Linkedin_PROJEKTI\flight-network-explorer\` (van repozitorijuma). Sirovi fajl se ne commit-uje.

## 2. Pokretanje

```bash
cd E:\Linkedin_PROJEKTI\flight-network-explorer\flight-network-explorer
.venv\Scripts\activate
python pipeline/build_dataset.py --wizz ..\wizzair_network.json
```

Skripta:
1. preuzme OurAirports `airports.csv` u `data/raw/` ako ga nema (obriši fajl da bi se osvežio);
2. očisti nazive, spoji BSL i MLH, dopuni ICAO, naziv, grad i vremensku zonu;
3. primeni ručne odluke iz `data/manual/overrides.json`;
4. validira koordinate, kodove, duplikate, referencijalni integritet i pokrivenost BEG/INI i drugog nivoa;
5. upiše `data/curated/*.json` **samo ako validacija prođe**. Inače ostaje prethodna verzija.

## 3. Pregled

Otvori `data/curated/validation_report.md`: tabele za BEG i INI, greške, upozorenja i napomene. Uporedi direktne linije sa zvaničnim sajtom ili vestima. U GitHub Desktop pregledaj razlike u `routes.json` pre commit-a.

## 4. Ručne odluke

Primer isključenja otkazane linije u `data/manual/overrides.json`:

```json
{
  "origin": "BEG",
  "destination": "FDH",
  "action": "exclude",
  "both_directions": true,
  "reason": "kratko obrazloženje",
  "source_url": "https://...",
  "checked_at": "2026-12-14"
}
```

Odluka bez `source_url` je greška i zaustavlja izvoz.

## 5. Testovi

```bash
python -m pytest pipeline/tests
```
