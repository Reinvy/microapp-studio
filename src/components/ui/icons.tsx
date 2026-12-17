import type { ReactNode, SVGProps } from 'react';

export type IconProps = Omit<SVGProps<SVGSVGElement>, 'children'> & {
  title?: string;
};

function SvgIcon({
  title,
  children,
  ...props
}: IconProps & { children: ReactNode }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width={20}
      height={20}
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.5}
      strokeLinecap="square"
      strokeLinejoin="miter"
      focusable="false"
      aria-hidden={title ? undefined : true}
      role={title ? 'img' : undefined}
      {...props}
    >
      {title ? <title>{title}</title> : null}
      {children}
    </svg>
  );
}

export function ArrowRightIcon(props: IconProps) {
  return (
    <SvgIcon {...props}>
      <path d="M3 10h13" />
      <path d="M11 5l5 5-5 5" />
    </SvgIcon>
  );
}

export function ArrowLeftIcon(props: IconProps) {
  return (
    <SvgIcon {...props}>
      <path d="M17 10H4" />
      <path d="M9 5l-5 5 5 5" />
    </SvgIcon>
  );
}

export function ArrowUpIcon(props: IconProps) {
  return (
    <SvgIcon {...props}>
      <path d="M10 17V4" />
      <path d="M5 9l5-5 5 5" />
    </SvgIcon>
  );
}

export function ArrowDownIcon(props: IconProps) {
  return (
    <SvgIcon {...props}>
      <path d="M10 3v13" />
      <path d="M5 11l5 5 5-5" />
    </SvgIcon>
  );
}

export function ChevronRightIcon(props: IconProps) {
  return (
    <SvgIcon {...props}>
      <path d="M7 4l6 6-6 6" />
    </SvgIcon>
  );
}

export function ChevronLeftIcon(props: IconProps) {
  return (
    <SvgIcon {...props}>
      <path d="M13 4l-6 6 6 6" />
    </SvgIcon>
  );
}

export function ChevronDownIcon(props: IconProps) {
  return (
    <SvgIcon {...props}>
      <path d="M4 7l6 6 6-6" />
    </SvgIcon>
  );
}

export function ChevronUpIcon(props: IconProps) {
  return (
    <SvgIcon {...props}>
      <path d="M4 13l6-6 6 6" />
    </SvgIcon>
  );
}

export function PlusIcon(props: IconProps) {
  return (
    <SvgIcon {...props}>
      <path d="M10 4v12" />
      <path d="M4 10h12" />
    </SvgIcon>
  );
}

export function MinusIcon(props: IconProps) {
  return (
    <SvgIcon {...props}>
      <path d="M4 10h12" />
    </SvgIcon>
  );
}

export function CloseIcon(props: IconProps) {
  return (
    <SvgIcon {...props}>
      <path d="M5 5l10 10" />
      <path d="M15 5L5 15" />
    </SvgIcon>
  );
}

export function CheckIcon(props: IconProps) {
  return (
    <SvgIcon {...props}>
      <path d="M4 10l4 4 8-8" />
    </SvgIcon>
  );
}

export function MenuIcon(props: IconProps) {
  return (
    <SvgIcon {...props}>
      <path d="M3 6h14" />
      <path d="M3 10h14" />
      <path d="M3 14h14" />
    </SvgIcon>
  );
}

export function TrashIcon(props: IconProps) {
  return (
    <SvgIcon {...props}>
      <path d="M4 6h12" />
      <path d="M8 6V4h4v2" />
      <path d="M6 6l1 10h6l1-10" />
      <path d="M9 9v4" />
      <path d="M11 9v4" />
    </SvgIcon>
  );
}

export function CopyIcon(props: IconProps) {
  return (
    <SvgIcon {...props}>
      <path d="M7 7h9v9H7z" />
      <path d="M13 5H4v9" />
    </SvgIcon>
  );
}

export function PencilIcon(props: IconProps) {
  return (
    <SvgIcon {...props}>
      <path d="M4 16l1-4L14 3l3 3-9 9-4 1z" />
      <path d="M12 5l3 3" />
    </SvgIcon>
  );
}

export function SearchIcon(props: IconProps) {
  return (
    <SvgIcon {...props}>
      <circle cx="9" cy="9" r="5" />
      <path d="M13 13l4 4" />
    </SvgIcon>
  );
}

export function DownloadIcon(props: IconProps) {
  return (
    <SvgIcon {...props}>
      <path d="M10 3v10" />
      <path d="M6 9l4 4 4-4" />
      <path d="M4 16h12" />
    </SvgIcon>
  );
}

export function UploadIcon(props: IconProps) {
  return (
    <SvgIcon {...props}>
      <path d="M10 13V3" />
      <path d="M6 7l4-4 4 4" />
      <path d="M4 16h12" />
    </SvgIcon>
  );
}

export function ExternalLinkIcon(props: IconProps) {
  return (
    <SvgIcon {...props}>
      <path d="M11 4h5v5" />
      <path d="M16 4l-7 7" />
      <path d="M9 5H5v10h10v-4" />
    </SvgIcon>
  );
}

export function InfoIcon(props: IconProps) {
  return (
    <SvgIcon {...props}>
      <circle cx="10" cy="10" r="7" />
      <path d="M10 9v5" />
      <path d="M10 6.5h.01" />
    </SvgIcon>
  );
}

export function AlertTriangleIcon(props: IconProps) {
  return (
    <SvgIcon {...props}>
      <path d="M10 3l7 13H3L10 3z" />
      <path d="M10 8v4" />
      <path d="M10 14h.01" />
    </SvgIcon>
  );
}

export function CheckCircleIcon(props: IconProps) {
  return (
    <SvgIcon {...props}>
      <circle cx="10" cy="10" r="7" />
      <path d="M7 10l2 2 4-4" />
    </SvgIcon>
  );
}

export function EyeIcon(props: IconProps) {
  return (
    <SvgIcon {...props}>
      <path d="M2 10c2-4 5-6 8-6s6 2 8 6c-2 4-5 6-8 6s-6-2-8-6z" />
      <circle cx="10" cy="10" r="2" />
    </SvgIcon>
  );
}

export function SmartphoneIcon(props: IconProps) {
  return (
    <SvgIcon {...props}>
      <path d="M6 3h8v14H6z" />
      <path d="M9 14h2" />
    </SvgIcon>
  );
}

export function MonitorIcon(props: IconProps) {
  return (
    <SvgIcon {...props}>
      <path d="M3 4h14v9H3z" />
      <path d="M7 17h6" />
      <path d="M10 13v4" />
    </SvgIcon>
  );
}

export function SettingsIcon(props: IconProps) {
  return (
    <SvgIcon {...props}>
      <path d="M3 6h14" />
      <path d="M3 14h14" />
      <path d="M7 4v4" />
      <path d="M13 12v4" />
    </SvgIcon>
  );
}

export function DatabaseIcon(props: IconProps) {
  return (
    <SvgIcon {...props}>
      <ellipse cx="10" cy="5" rx="6" ry="2" />
      <path d="M4 5v10c0 1.1 2.7 2 6 2s6-.9 6-2V5" />
      <path d="M4 10c0 1.1 2.7 2 6 2s6-.9 6-2" />
    </SvgIcon>
  );
}

export function LayersIcon(props: IconProps) {
  return (
    <SvgIcon {...props}>
      <path d="M10 3l7 4-7 4-7-4 7-4z" />
      <path d="M3 10l7 4 7-4" />
      <path d="M3 13l7 4 7-4" />
    </SvgIcon>
  );
}

export function FileTextIcon(props: IconProps) {
  return (
    <SvgIcon {...props}>
      <path d="M5 3h7l3 3v11H5z" />
      <path d="M12 3v3h3" />
      <path d="M8 10h4" />
      <path d="M8 13h4" />
    </SvgIcon>
  );
}

export function LinkIcon(props: IconProps) {
  return (
    <SvgIcon {...props}>
      <path d="M8 12l4-4" />
      <path d="M7 13l-2 2a3 3 0 014-4l1-1" />
      <path d="M13 7l2-2a3 3 0 014 4l-2 2" />
    </SvgIcon>
  );
}

export function LogOutIcon(props: IconProps) {
  return (
    <SvgIcon {...props}>
      <path d="M8 4H4v12h4" />
      <path d="M9 10h8" />
      <path d="M14 6l4 4-4 4" />
    </SvgIcon>
  );
}

export function RefreshIcon(props: IconProps) {
  return (
    <SvgIcon {...props}>
      <path d="M16 8a6 6 0 00-10-2L4 8" />
      <path d="M4 4v4h4" />
      <path d="M4 12a6 6 0 0010 2l2-2" />
      <path d="M16 16v-4h-4" />
    </SvgIcon>
  );
}

export function GlobeIcon(props: IconProps) {
  return (
    <SvgIcon {...props}>
      <circle cx="10" cy="10" r="7" />
      <path d="M3 10h14" />
      <path d="M10 3c3 3 3 11 0 14" />
      <path d="M10 3c-3 3-3 11 0 14" />
    </SvgIcon>
  );
}

export function UserIcon(props: IconProps) {
  return (
    <SvgIcon {...props}>
      <circle cx="10" cy="7" r="3" />
      <path d="M4 17c0-3 3-5 6-5s6 2 6 5" />
    </SvgIcon>
  );
}

export function HistoryIcon(props: IconProps) {
  return (
    <SvgIcon {...props}>
      <path d="M4 10a6 6 0 106-6" />
      <path d="M4 4v4h4" />
      <path d="M10 7v3l2 2" />
    </SvgIcon>
  );
}

export function SlidersIcon(props: IconProps) {
  return (
    <SvgIcon {...props}>
      <path d="M4 5h12" />
      <path d="M4 10h12" />
      <path d="M4 15h12" />
      <path d="M7 3v4" />
      <path d="M13 8v4" />
      <path d="M8 13v4" />
    </SvgIcon>
  );
}

export function LockIcon(props: IconProps) {
  return (
    <SvgIcon {...props}>
      <path d="M5 9h10v8H5z" />
      <path d="M7 9V6a3 3 0 016 0v3" />
    </SvgIcon>
  );
}
