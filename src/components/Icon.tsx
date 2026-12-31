const PATHS = {
  learn: 'M12 6.5C10 5 7.5 4.5 4 4.5v13c3.5 0 6 .5 8 2 2-1.5 4.5-2 8-2v-13c-3.5 0-6 .5-8 2Zm0 0v13',
  library: 'M4.5 4.5H8v15H4.500zM8 4.500h3.500v15H8zM13.600 6l3.400-.9 3.600 13.400-3.400.9z',
  progress: 'M4 19.5h16M6.5 19.5v-6M12 19.5V9M17.5 19.5V4.5',
  speaker: 'M4 9.5v5h3.5l5 4v-13l-5 4H4ZM16 9a4.2 4.2 0 0 1 0 6M18.6 6.5a7.8 7.8 0 0 1 0 11',
  bookmark: 'M6.5 4.5h11v15.5L12 16l-5.5 4z',
  close: 'M6 6l12 12M18 6 6 18',
  back: 'M14.5 5.5 8 12l6.5 6.5',
  forward: 'M9.5 5.5 16 12l-6.5 6.5',
  down: 'M5.5 9.5 12 16l6.5-6.5',
  search: 'M10.5 17.5a7 7 0 1 0 0-14 7 7 0 0 0 0 14Zm5-2 5 5',
  brush: 'M19.5 4.5c-5 2-9 6-11 10l2 2c4-2 8-6 10-11ZM8 15.5c-2 .3-2.7 1.7-2.9 4 2.300 0 4.200-.5 4.700-2.300',
  replay: 'M5 12a7 7 0 1 0 2.2-5.100M5 4.500v4h4',
  check: 'M5 12.500l4.500 4.500L19 7.500',
  flag: 'M6.500 20.500v-16h11l-2.500 4 2.500 4h-11',
  sheet: 'M4.500 4.500h6v6h-6zM13.500 4.500h6v6h-6zM4.500 13.500h6v6h-6zM13.500 13.500h6v6h-6z',
  undo: 'M8.500 6.500l-4 4 4 4M4.500 10.500h10a4.500 4.500 0 0 1 0 9H11',
} as const;

export type IconName = keyof typeof PATHS;

export function Icon({ name, size = 22, filled = false }: { name: IconName; size?: number; filled?: boolean }) {
  return (
    <svg
      className="icon"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill={filled ? 'currentColor' : 'none'}
      stroke="currentColor"
      strokeWidth={1.5}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={PATHS[name]} />
    </svg>
  );
}
