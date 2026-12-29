# Klimatysta

Opady w 1026 miastach i 16 województwach w 2026 roku. Wybierz miesiąc lub okres od stycznia do ostatniego dnia z danymi. Link zachowuje wybór, np. `?miasto=Warszawa&miesiac=7`.

## Dane

[Open-Meteo](https://open-meteo.com/en/docs/historical-weather-api), ERA5 / Copernicus, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Suma dobowa precipitation_sum w mm, strefa Europe/Warsaw. Reanaliza dla siatki ok. 25 km z opóźnieniem ok. 5 dni. To oszacowania dla okolicy miasta. Nie należy ich interpretować jako średnich wojewódzkich.

Norma to średnia sum za taki sam okres w każdym z 30 lat 1991–2020. Pełny luty obejmuje także 29 lutego w latach przestępnych. Odchylenie procentowe to 100 × (suma − norma) / norma. Przy zerowej normie pokazujemy tylko różnicę w mm. Dane norm w pliku JSON to sumy z 30 lat w dziesiątych częściach mm, a dane bieżące to mm.

## Uruchomienie

Statyczna strona bez kompilacji. GitHub Pages z gałęzi main, katalog główny. Lokalnie uruchom `python3 -m http.server 8000`. Testy i aktualizacja wymagają Node 22 lub nowszego, odpowiednio `node --test` i `node update.mjs`.

GitHub Actions sprawdza dane codziennie o 09:21 UTC. Normy liczone są przy pierwszym pobraniu. Przy zmianie współrzędnych usuń odpowiedni wpis w data.json i uruchom workflow ponownie. Strona czyta aktualny data.json z gałęzi main niezależnie od wdrożeń Pages. W razie braku świeżych danych pyta bezpośrednio Open-Meteo i zapisuje wynik lokalnie. Braki wewnątrz szeregu powodują odrzucenie aktualizacji.

## Miasta i regiony

Katalog obejmuje 1026 miast. Wpisz początek nazwy (także bez polskich znaków) lub wybierz województwo na mapie. GitHub Actions aktualizuje codziennie wspólny plik dla 18 stolic województw i Łomży. Dla pozostałych miast przeglądarka odpytuje Open-Meteo przy wyborze, zachowuje normy i odświeża dane po zmianie dnia. Wymaga to dostępu do sieci i podlega limitom publicznego API.

Katalog towns.mjs jest adaptacją [polish-cities 2026.0.2](https://github.com/jarekosm/polish-cities) Jarosława Osmólskiego, GUS i © [autorzy OpenStreetMap](https://www.openstreetmap.org/copyright), udostępnioną na [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/). Nazwy powtarzające się rozróżnia województwo. Dla 18 stolic zachowujemy dotychczasowe współrzędne.

Granice pochodzą z [PolandGeoJson](https://github.com/jusuff/PolandGeoJson), domena publiczna. Plik borders.json zawiera uproszczone wielokąty w kolejności TERC. Po zmianie granic uruchom `python generate.py` i przelicz normy regionalne od zera bez poprzedniego regions.json.

Średnie wojewódzkie wylicza codziennie o 07:37 UTC skrypt regions.py. Wykorzystuje dobowe sumy NOAA CPC Unified dostarczone przez [NOAA PSL, Boulder, Colorado, USA](https://psl.noaa.gov/data/gridded/data.cpc.globalprecip.html). Wyznacza przecięcia komórek 0,5° z województwami i ich powierzchnie w EPSG:3035. Dla każdej doby normalizuje wagi względem powierzchni z danymi. Gdy pokrycie spada do 84% lub niżej, odrzucamy aktualizację za 2026 r. W historii obliczamy średnie dobowe z lat o wystarczającym pokryciu (co najmniej 25 z 30). Pole years przechowuje ich liczbę. Pole norm dla regionów to średnia dobowa w mm pomnożona przez 300. W latach przestępnych 28 i 29 lutego stanowią jedną łączną obserwację. Wyniki regionalne i miejskie mają osobne daty końcowe, rozdzielczości i definicje doby. Porównania do normy zawsze korzystają z jednego źródła.

## Kolejne etapy

1. Usłonecznienie – suma godzin ze słońcem na tle normy.
2. Wiatr – średnia prędkość wiatru na wysokości 10 m.
3. Temperatura – średnia temperatura powietrza na wysokości 2 m i odchylenie w °C.
4. Śnieg – do rozważenia po wdrożeniu trzech poprzednich modułów.
