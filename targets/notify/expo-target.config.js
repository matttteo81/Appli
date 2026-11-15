/** @type {import('@bacons/apple-targets/app.plugin').ConfigFunction} */
module.exports = (config) => ({
  // Extension de notification : s'exécute à la réception d'une notification,
  // même app fermée. Elle met à jour les widgets (photo en direct, « tu me
  // manques ») et joint la photo à la notification.
  type: 'notification-service',
  name: 'FilNotify',
  deploymentTarget: '17.0',
  frameworks: ['UserNotifications', 'WidgetKit', 'ImageIO'],
  entitlements: {
    'com.apple.security.application-groups': [
      'group.com.matteo81.fil.widgets',
    ],
  },
});
