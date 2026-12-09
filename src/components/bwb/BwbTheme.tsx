import { Moon, Sun } from 'lucide-react';
import { Button } from '@/components/ui/button';
import '@/styles/bwb-theme.css';

import type { BwbTheme } from './useBwbTheme';

export function BwbThemeToggle({theme,choose}: {theme:BwbTheme;choose:(v:BwbTheme)=>void}) {
  return <div role="group" aria-label="Workspace appearance" className="flex flex-wrap items-center gap-1">
    <Button size="sm" type="button" variant={theme==='midnight'?'default':'outline'} aria-pressed={theme==='midnight'} onClick={()=>choose('midnight')}><Moon className="mr-1.5 h-4 w-4" aria-hidden/>Midnight Blue</Button>
    <Button size="sm" type="button" variant={theme==='classic'?'default':'outline'} aria-pressed={theme==='classic'} onClick={()=>choose('classic')}><Sun className="mr-1.5 h-4 w-4" aria-hidden/>Classic</Button>
  </div>;
}

export function BwbProgress({label,value,total}: {label:string;value:number;total:number}) {
  return <progress aria-label={label} className="bwb-progress block h-2 w-full" value={value} max={Math.max(total,1)}/>;
}
