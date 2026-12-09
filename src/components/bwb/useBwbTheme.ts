import {useState} from 'react';

export type BwbTheme = 'midnight' | 'classic';
const key = 'bwb:appearance:v1';

export function useBwbTheme() {
  const [theme,setTheme]=useState<BwbTheme>(() => {
    try { return window.localStorage.getItem(key) === 'classic' ? 'classic' : 'midnight'; }
    catch { return 'midnight'; }
  });
  function choose(next: BwbTheme) {
    setTheme(next);
    try { window.localStorage.setItem(key,next); } catch { /* Theme still works for this visit. */ }
  }
  return {theme,choose};
}
