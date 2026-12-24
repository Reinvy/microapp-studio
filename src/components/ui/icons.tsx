import type { SVGProps } from 'react';
import {
  List as LucideList,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Check as LucideCheck,
  ChevronDown,
  ChevronLeft as LucideChevronLeft,
  ChevronRight,
  ChevronUp as LucideChevronUp,
  Copy as LucideCopy,
  Database,
  Download,
  ExternalLink,
  Eye as LucideEye,
  FileText,
  Globe,
  History,
  Layers as LucideLayers,
  Link as LucideLink,
  Lock as LucideLock,
  LogOut,
  Menu,
  Minus,
  Monitor as LucideMonitor,
  Pencil,
  Plus as LucidePlus,
  RefreshCw,
  Search as LucideSearch,
  Settings,
  Smartphone as LucideSmartphone,
  SlidersHorizontal,
  Trash2,
  Upload,
  User,
  X as LucideX,
  CircleCheck,
  Info,
  TriangleAlert,
  GripVertical as LucideGripVertical,
  MoreHorizontal as LucideMoreHorizontal,
  Undo2 as LucideUndo2,
  Redo2 as LucideRedo2,
  Move as LucideMove,
  Maximize2 as LucideMaximize2,
  Minimize2 as LucideMinimize2,
  Palette as LucidePalette,
  LayoutGrid as LucideLayoutGrid,
  MousePointer as LucideMousePointer,
  Tablet as LucideTablet,
  Sun as LucideSun,
  Moon as LucideMoon,
  Unlock as LucideUnlock,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';

export type IconProps = Omit<SVGProps<SVGSVGElement>, 'children'> & {
  title?: string;
  size?: string | number;
  strokeWidth?: string | number;
};

function createIcon(IconComponent: LucideIcon) {
  function WrappedIcon({
    title,
    size = 20,
    strokeWidth = 1.75,
    ...rest
  }: IconProps) {
    const ariaLabel = rest['aria-label'];
    const labelled = Boolean(title || ariaLabel);
    const { 'aria-hidden': ariaHidden, ...other } = rest;

    return (
      <IconComponent
        size={size}
        strokeWidth={strokeWidth}
        role={labelled ? 'img' : undefined}
        aria-hidden={labelled ? undefined : (ariaHidden ?? true)}
        {...other}
        aria-label={ariaLabel ?? (title ? title : undefined)}
      >
        {title ? <title>{title}</title> : null}
      </IconComponent>
    );
  }
  return WrappedIcon;
}

export const ArrowRightIcon = createIcon(ArrowRight);
export const ArrowLeftIcon = createIcon(ArrowLeft);
export const ArrowUpIcon = createIcon(ArrowUp);
export const ArrowDownIcon = createIcon(ArrowDown);
export const ChevronRightIcon = createIcon(ChevronRight);
export const ChevronLeftIcon = createIcon(LucideChevronLeft);
export const ChevronDownIcon = createIcon(ChevronDown);
export const ChevronUpIcon = createIcon(LucideChevronUp);
export const PlusIcon = createIcon(LucidePlus);
export const MinusIcon = createIcon(Minus);
export const CloseIcon = createIcon(LucideX);
export const CheckIcon = createIcon(LucideCheck);
export const MenuIcon = createIcon(Menu);
export const TrashIcon = createIcon(Trash2);
export const CopyIcon = createIcon(LucideCopy);
export const PencilIcon = createIcon(Pencil);
export const SearchIcon = createIcon(LucideSearch);
export const DownloadIcon = createIcon(Download);
export const UploadIcon = createIcon(Upload);
export const ExternalLinkIcon = createIcon(ExternalLink);
export const InfoIcon = createIcon(Info);
export const AlertTriangleIcon = createIcon(TriangleAlert);
export const CheckCircleIcon = createIcon(CircleCheck);
export const EyeIcon = createIcon(LucideEye);
export const SmartphoneIcon = createIcon(LucideSmartphone);
export const MonitorIcon = createIcon(LucideMonitor);
export const SettingsIcon = createIcon(Settings);
export const DatabaseIcon = createIcon(Database);
export const LayersIcon = createIcon(LucideLayers);
export const FileTextIcon = createIcon(FileText);
export const LinkIcon = createIcon(LucideLink);
export const LogOutIcon = createIcon(LogOut);
export const RefreshIcon = createIcon(RefreshCw);
export const GlobeIcon = createIcon(Globe);
export const UserIcon = createIcon(User);
export const HistoryIcon = createIcon(History);
export const SlidersIcon = createIcon(SlidersHorizontal);
export const LockIcon = createIcon(LucideLock);

export const Sun = createIcon(LucideSun);
export const Moon = createIcon(LucideMoon);
export const Monitor = createIcon(LucideMonitor);
export const Desktop = createIcon(LucideMonitor);
export const Plus = createIcon(LucidePlus);
export const Search = createIcon(LucideSearch);
export const GripVertical = createIcon(LucideGripVertical);
export const Copy = createIcon(LucideCopy);
export const Eye = createIcon(LucideEye);
export const Lock = createIcon(LucideLock);
export const Unlock = createIcon(LucideUnlock);
export const ChevronUp = createIcon(LucideChevronUp);
export const ChevronLeft = createIcon(LucideChevronLeft);
export const MoreHorizontal = createIcon(LucideMoreHorizontal);
export const Check = createIcon(LucideCheck);
export const X = createIcon(LucideX);
export const Undo2 = createIcon(LucideUndo2);
export const Redo2 = createIcon(LucideRedo2);
export const Move = createIcon(LucideMove);
export const Maximize2 = createIcon(LucideMaximize2);
export const Minimize2 = createIcon(LucideMinimize2);
export const Palette = createIcon(LucidePalette);
export const Layers = createIcon(LucideLayers);
export const ListIcon = createIcon(LucideList);
export const List = createIcon(LucideList);
export const LayoutGrid = createIcon(LucideLayoutGrid);
export const MousePointer = createIcon(LucideMousePointer);
export const Smartphone = createIcon(LucideSmartphone);
export const Tablet = createIcon(LucideTablet);

export const SunIcon = Sun;
export const MoonIcon = Moon;
export const MonitorToggleIcon = Monitor;
export const TabletIcon = Tablet;
export const UnlockIcon = Unlock;
