/** @type {import('@bacons/apple-targets/app.plugin').ConfigFunction} */
module.exports = (config) => ({
  // « Envoyer à Fil » : dans Spotify, Apple Music, Deezer, YouTube Music…
  // Partager → Fil envoie le morceau à ta moitié (carte Playlist + widget).
  type: 'share',
  name: 'FilShare',
  deploymentTarget: '17.0',
  frameworks: ['SwiftUI', 'UniformTypeIdentifiers', 'WidgetKit'],
  entitlements: {
    'com.apple.security.application-groups': [
      'group.com.matteo81.fil.widgets',
    ],
  },
});
