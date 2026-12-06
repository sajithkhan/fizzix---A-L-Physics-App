import { useCallback } from 'react';
import { BackHandler } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';

/** On a tab other than Home, Android Back goes to Home first, like any tabbed app. */
export function useTabBack() {
  const router = useRouter();
  useFocusEffect(
    useCallback(() => {
      const sub = BackHandler.addEventListener('hardwareBackPress', () => {
        router.replace('/home');
        return true;
      });
      return () => sub.remove();
    }, [router]),
  );
}
