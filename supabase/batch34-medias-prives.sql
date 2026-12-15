-- =====================================================================
-- Batch 34 : vocaux et GIF privés 🔒
-- =====================================================================
-- ⚠️ À lancer SEULEMENT quand le build 37 est installé sur vos DEUX
-- téléphones : les versions plus anciennes n'afficheraient plus vos GIF
-- et ne liraient plus les vocaux.
-- =====================================================================
update storage.buckets set public = false where id in ('voice', 'gifs');
