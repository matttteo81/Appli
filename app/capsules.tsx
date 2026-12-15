import { Redirect } from 'expo-router';

/**
 * Les capsules et les petits mots ne font plus qu'un (batch31) : tout vit
 * sur l'écran /notes, affiché sous le nom « Capsules ». Cette route reste
 * pour les anciens liens.
 */
export default function Capsules() {
  return <Redirect href="/notes" />;
}
