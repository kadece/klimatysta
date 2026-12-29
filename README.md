# Klimatysta

Opady w 18 miastach wojewódzkich w 2026 roku. Wybierz miesiąc lub okres od stycznia do ostatniego dnia z danymi. Link zachowuje wybór, np. `?miasto=Warszawa&miesiac=7`.

## Dane

[Open-Meteo](https://open-meteo.com/en/docs/historical-weather-api), ERA5 / Copernicus, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Suma dobowa precipitation_sum w mm, strefa Europe/Warsaw. Reanaliza dla siatki ok. 25 km z opóźnieniem ok. 5 dni. To oszacowania dla okolicy miasta. Nie należy ich interpretować jako średnich wojewódzkich.

Norma to średnia sum za taki sam okres w każdym z 30 lat 1991–2020. Pełny luty obejmuje także 29 lutego w latach przestępnych. Odchylenie procentowe to 100 × (suma − norma) / norma. Przy zerowej normie pokazujemy tylko różnicę w mm. Dane norm w pliku JSON to sumy z 30 lat w dziesiątych częściach mm, a dane bieżące to mm.

## Uruchomienie

Statyczna strona bez kompilacji. GitHub Pages z gałęzi main, katalog główny. Lokalnie uruchom `python3 -m http.server 8000`. Testy i aktualizacja wymagają Node 22 lub nowszego, odpowiednio `node --test` i `node update.mjs`.

GitHub Actions sprawdza dane codziennie o 09:21 UTC. Normy liczone są przy pierwszym pobraniu. Przy zmianie współrzędnych usuń odpowiedni wpis w data.json i uruchom workflow ponownie. Strona czyta aktualny data.json z gałęzi main niezależnie od wdrożeń Pages. W razie braku świeżych danych pyta bezpośrednio Open-Meteo i zapisuje wynik lokalnie. Braki wewnątrz szeregu powodują odrzucenie aktualizacji.
