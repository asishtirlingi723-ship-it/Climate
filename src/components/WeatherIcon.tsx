import { Cloud, CloudDrizzle, CloudRain, CloudSun, Sun, Wind } from 'lucide-react';

interface WeatherIconProps {
  condition: string;
  className?: string;
}

export function WeatherIcon({ condition, className = 'w-6 h-6' }: WeatherIconProps) {
  const lower = condition.toLowerCase();
  if (lower.includes('heavy rain') || lower.includes('rainy')) {
    return <CloudRain className={`${className} text-sky-600`} aria-hidden="true" />;
  }
  if (lower.includes('shower') || lower.includes('drizzle')) {
    return <CloudDrizzle className={`${className} text-sky-500`} aria-hidden="true" />;
  }
  if (lower.includes('wind')) {
    return <Wind className={`${className} text-sky-700`} aria-hidden="true" />;
  }
  if (lower.includes('partly')) {
    return <CloudSun className={`${className} text-amber-500`} aria-hidden="true" />;
  }
  if (lower.includes('cloud') || lower.includes('overcast')) {
    return <Cloud className={`${className} text-slate-500`} aria-hidden="true" />;
  }
  return <Sun className={`${className} text-amber-500`} aria-hidden="true" />;
}
