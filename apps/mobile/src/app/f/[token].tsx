import { Redirect } from 'expo-router';

/**
 * ST-61 · a shared Fizzle link (https://<share host>/f/<token>) opened in the app: a friend
 * plays today's Fizzle themselves. The link only says whose result it was; the web page shows
 * that, so the app goes straight to the Fizzle.
 */
export default function SharedFizzle() {
  return <Redirect href="/fizzle" />;
}
