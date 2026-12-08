# Google / YouTube source validation — 8 December 2026

The official Google dataset README confirms the public BigQuery dataset `bigquery-public-data.google_ads_transparency_center` with `creative_stats` and `removed_creative_stats`. It documents advertiser/creative identifiers, source-page links, formats, regional delivery dates and impression ranges. Regional statistics cover the EEA and Turkey; this does not establish UK-only coverage. Null delivery figures must remain unavailable. Regional impressions cannot be presented as unique reach. Its schema does not establish a YouTube channel identifier or downloadable preview media.

Source: https://storage.googleapis.com/ads-transparency-center/api-data/README.txt
Schema: https://console.cloud.google.com/bigquery?ws=!1m5!1m4!4m3!1sbigquery-public-data!2sgoogle_ads_transparency_center!3screative_stats

The dataset is subject to Google's general and additional Transparency terms. The linked terms page did not expose readable text to the research tool, so commercial reuse, retention and preview rights have not been validated. No Google integration is advertised or enabled.

No authenticated Google Cloud query project is connected. Ten-advertiser query testing and field/region sampling have **not** been executed. No billing account, query job, scraping, bulk export, media download or paid integration was created.

Next validation should use an existing approved sandbox/project, schema inspection, dry runs and a strict `maximumBytesBilled` limit. Start with Nike, IKEA, Apple, Google, Amazon, Samsung, L'Oréal, Adidas, Dyson and Booking.com. Match disclosed/legal advertiser identities and domains manually rather than treating similar names as verified. Record actual format values, delivery ranges, source-link availability and regional gaps; check whether any supported regional video record links to an official YouTube creative. Do not infer global or UK-only coverage from an EEA sample, or platform from a video format alone. If the bounded query is refused for its estimated scan size, stop rather than increasing billing automatically.
