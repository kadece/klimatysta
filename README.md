# Klimatysta

Opady, usłonecznienie, wiatr, temperatura i pokrywa śnieżna w 1026 miastach i 16 województwach w latach 1941–2026. Wybierz rok i okres. Link zachowuje wybór, np. `?miasto=Warszawa&miesiac=7`.

## Dane

[Open-Meteo](https://github.com/open-meteo/open-data), ERA5 / Copernicus, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Opady dobowe w mm. Okno 24 godzin od 23:00 UTC poprzedniego dnia odpowiada stałemu przesunięciu UTC+1 użytemu przy początkowym pobraniu. Reanaliza dla siatki ok. 25 km z opóźnieniem ok. 5 dni. To oszacowania dla okolicy miasta. Nie należy ich interpretować jako średnich wojewódzkich. Archiwum zaczyna się w 1941 r., bo doba liczona od 23:00 UTC poprzedniego dnia dla 1940-01-01 wymagałaby godziny z 1939 r., której Open-Meteo nie udostępnia (ERA5 startuje 1940-01-01).

Norma to średnia sum za taki sam okres w każdym z 30 lat 1991–2020. Pełny luty obejmuje także 29 lutego w latach przestępnych. Odchylenie procentowe to 100 × (suma − norma) / norma. Przy zerowej normie pokazujemy tylko różnicę w mm. Dane norm w pliku JSON to sumy z 30 lat w dziesiątych częściach mm, a dane bieżące to mm.

## Uruchomienie

Statyczna strona bez kompilacji. GitHub Pages z gałęzi main, katalog główny. Lokalnie uruchom `python3 -m http.server 8000`. Do uruchomienia testów służy `node --test` (Node 22+). Do aktualizacji potrzebny jest również Python z pakietami `pip install omfiles==1.2.0 numpy fsspec aiohttp requests`. Uruchom `node update.mjs`.

GitHub Actions sprawdza dane codziennie o 09:21 UTC. Z publicznych plików OM na AWS pobiera wycinki siatki dla Polski. Pliki historyczne i zakończone okresy są przechowywane w pamięci podręcznej Actions. Dwa najnowsze bloki 21-dniowe są odświeżane przy każdym przebiegu. Jeśli brakuje doby w środku szeregu, zakres się skrócił lub testy wykryły błąd, opublikowany zestaw zostaje zachowany.

## Miasta i regiony

1026 miast korzysta z 560 punktów siatki ERA5. Wpisz początek nazwy (także bez polskich znaków) lub wybierz województwo na mapie. Współrzędne zaokrąglamy do najbliższego punktu co 0,25°. Miasta z tym samym punktem mają identyczne wyniki. Przeglądarka pobiera odpowiedni plik z katalogu `grid`, bez wywoływania API pogodowego. Nazwa pliku odpowiada szerokości geograficznej pomnożonej przez 4, klucz w pliku to długość pomnożona przez 4. Zachowujemy data.json dla starszych wersji HTML.

Katalog towns.mjs jest adaptacją [polish-cities 2026.0.2](https://github.com/jarekosm/polish-cities) Jarosława Osmólskiego, GUS i © [autorzy OpenStreetMap](https://www.openstreetmap.org/copyright), udostępnioną na [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/). Nazwy powtarzające się rozróżnia województwo. Dla 18 stolic zachowujemy dotychczasowe współrzędne.

Granice pochodzą z [PolandGeoJson](https://github.com/jusuff/PolandGeoJson), domena publiczna. Plik borders.json zawiera uproszczone wielokąty w kolejności TERC. Po zmianie granic uruchom `python generate.py` i przelicz normy regionalne od zera bez poprzedniego regions.json.

Średnie wojewódzkie wylicza codziennie o 07:37 UTC skrypt regions.py. Wykorzystuje dobowe sumy NOAA CPC Unified dostarczone przez [NOAA PSL, Boulder, Colorado, USA](https://psl.noaa.gov/data/gridded/data.cpc.globalprecip.html). Wyznacza przecięcia komórek 0,5° z województwami i ich powierzchnie w EPSG:3035. Dla każdej doby normalizuje wagi względem powierzchni z danymi. Gdy pokrycie spada do 84% lub niżej, odrzucamy aktualizację za 2026 r. W historii obliczamy średnie dobowe z lat o wystarczającym pokryciu (co najmniej 25 z 30). Pole years przechowuje ich liczbę. Pole norm dla regionów to średnia dobowa w mm pomnożona przez 300. W latach przestępnych 28 i 29 lutego stanowią jedną łączną obserwację. Wyniki regionalne i miejskie mają osobne daty końcowe, rozdzielczości i definicje doby. Porównania do normy zawsze korzystają z jednego źródła.

## Archiwum

Parametr adresu `rok` ustawia rok dla wykresów i mapy. Opcjonalny `porownaj` dotyczy tylko osobnej ramki, która zestawia wartości wybranego parametru za wspólne dni obu lat. W rankingu uwzględniamy pełne miesiące według sumy opadów, sumy godzin ze słońcem, średniej temperatury lub średniej prędkości wiatru. Wykres wieloletni wyróżnia niepełne okresy ukośnym wzorem.

Zadanie „Archiwum opadów” buduje pliki za lata 1941–2025 (miasta, ERA5) i 1979–2025 (województwa, NOAA CPC — dobowe sumy CPC zaczynają się 1979-01-01) w katalogu archive. Pierwszy rok archiwum wyznacza długość pliku, ostatnim pełnym rokiem jest 2025. Dane miejskie zapisujemy w dziesiątych częściach mm, a regionalne w mm. W latach przestępnych 29 lutego wchodzi do sumy 28 lutego. Braki NOAA zapisujemy jako null. W aktualizacji dziennej zmieniają się wyłącznie szeregi 2026.

## Usłonecznienie, wiatr i temperatura

Parametr adresu `parametr` przyjmuje wartości rain, sun, wind i temp. Zadanie Klimat ERA5 pobiera co dzień o 09:45 UTC wycinki Open-Meteo dla Polski. W katalogach climate przechowujemy szeregi w setnych częściach godziny, km/h lub °C. Pliki punktów i regionów obejmują lata 1941–2025. Plik now.json obejmuje rok 2026. Pełne przeliczenie można uruchomić przez workflow_dispatch.

Prędkość wyznaczamy z godzinnych składowych wektora wiatru na 10 m przed uśrednieniem. Temperaturę na 2 m oraz prędkość uśredniamy z równą wagą dób. W lutym przestępnym ostatnia pozycja zawiera średnią dni 28 i 29 i otrzymuje podwójną wagę. Norma to średnia wyników okresu z 30 lat. Usłonecznienie to szacunek na podstawie promieniowania bezpośredniego i geometrii Słońca. Dla każdej poprzedzającej godziny sprawdzamy, czy szacowane natężenie promieniowania bezpośredniego na powierzchnię prostopadłą do promieni przekracza 120 W/m². Zliczamy tylko czas powyżej horyzontu. Dane wojewódzkie nowych parametrów pochodzą z ERA5, ważone powierzchnią komórek w EPSG:3035.

## Pokrywa śnieżna

Widok `?parametr=snow` pokazuje liczbę dni z pokrywą o grubości co najmniej 1 cm o 07:00 w strefie Europe/Warsaw. Źródłem jest godzinne pole snow_depth (m) z [ERA5-Land w Open-Meteo](https://open-meteo.com/en/docs/historical-weather-api). Model może zawyżać grubość śniegu. Archiwum obejmuje lata 1950–2025 (początek ERA5-Land). Miasta korzystają z 973 punktów siatki 0,1°. Brakujący punkt zastępujemy pobliskim punktem z pełnymi danymi. Dla województw sumujemy dzienne udziały powierzchni z pokrywą na obszarze z danymi. Wymagamy ponad 84% pokrycia. Wyniki w climate/snow są zapisane w setnych częściach dnia, 29 lutego łączymy z 28 lutego. Różnice pokazujemy w dniach.

GitHub Actions sprawdza aktualizacje o 10:12 UTC. Uruchomienie ręczne przelicza historię. W widoku całego roku ranking dotyczy miesięcy zimowych (grudzień, styczeń i luty), natomiast główny wynik obejmuje cały wybrany okres.
