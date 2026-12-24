import type { CSSProperties } from 'react';
import {
  AlignLeft,
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  ArrowUpRight,
  Award,
  BarChart3,
  BookOpen,
  Briefcase,
  Building2,
  Calendar,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ChevronsDownUp,
  CircleDot,
  ClipboardList,
  Clock,
  Coffee,
  CreditCard,
  Download,
  Eye,
  FileText,
  Filter,
  Globe,
  Hash,
  Heart,
  Home,
  Image as ImageIcon,
  Info,
  Layers,
  LayoutGrid,
  Leaf,
  Lightbulb,
  Link as LinkIcon,
  List,
  Mail,
  MapPin,
  Menu,
  MessageSquare,
  MousePointerClick,
  Package,
  PanelTop,
  Phone,
  Quote,
  Rocket,
  Search,
  Settings,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  SquareCheck,
  SquareMousePointer,
  Star,
  Table,
  Tag,
  Target,
  TextCursorInput,
  ThumbsUp,
  Truck,
  Type,
  Upload,
  User,
  Users,
  Zap,
} from 'lucide-react';
import type { ComponentType } from '@/modules/apps/node-schema';

export interface CuratedIconProps {
  name?: string;
  size?: number;
  strokeWidth?: number;
  className?: string;
  decorative?: boolean;
  label?: string;
  style?: CSSProperties;
}

type LucideComponent = typeof Star;

const ICON_MAP: Record<string, LucideComponent> = {
  AlignLeft,
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  ArrowUpRight,
  Award,
  BarChart3,
  BookOpen,
  Briefcase,
  Building2,
  Calendar,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ChevronsDownUp,
  CircleDot,
  ClipboardList,
  Clock,
  Coffee,
  CreditCard,
  Download,
  Eye,
  FileText,
  Filter,
  Globe,
  Hash,
  Heart,
  Home,
  Image: ImageIcon,
  Info,
  Layers,
  LayoutGrid,
  Leaf,
  Lightbulb,
  Link: LinkIcon,
  List,
  Mail,
  MapPin,
  Menu,
  MessageSquare,
  MousePointerClick,
  Package,
  PanelTop,
  Phone,
  Quote,
  Rocket,
  Search,
  Settings,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  SquareCheck,
  SquareMousePointer,
  Star,
  Table,
  Tag,
  Target,
  TextCursorInput,
  ThumbsUp,
  Truck,
  Type,
  Upload,
  User,
  Users,
  Zap,
};

export function CuratedIcon({
  name,
  size = 20,
  strokeWidth = 1.75,
  className,
  decorative = true,
  label,
  style,
}: CuratedIconProps) {
  const IconComponent = (name && ICON_MAP[name]) || Star;
  const showLabel = !decorative && Boolean(label);
  return (
    <IconComponent
      size={size}
      strokeWidth={strokeWidth}
      className={className}
      style={style}
      aria-hidden={showLabel ? undefined : true}
      role={showLabel ? 'img' : undefined}
      aria-label={showLabel ? label : undefined}
      focusable="false"
    />
  );
}

const TYPE_ICON_NAME: Record<ComponentType, string> = {
  section: 'LayoutGrid',
  container: 'Package',
  stack: 'Layers',
  grid: 'LayoutGrid',
  spacer: 'ArrowUpRight',
  divider: 'ChevronDown',
  heading: 'Type',
  text: 'FileText',
  button: 'SquareMousePointer',
  link: 'Link',
  badge: 'Tag',
  callout: 'Info',
  icon: 'Star',
  quote: 'Quote',
  list: 'List',
  image: 'Image',
  accordion: 'ChevronsDownUp',
  tabs: 'PanelTop',
  navMenu: 'Menu',
  form: 'ClipboardList',
  fieldText: 'TextCursorInput',
  fieldEmail: 'Mail',
  fieldNumber: 'Hash',
  fieldTextarea: 'AlignLeft',
  fieldSelect: 'ChevronDown',
  fieldRadio: 'CircleDot',
  fieldCheckbox: 'SquareCheck',
  fieldDate: 'Calendar',
  records: 'Table',
  stat: 'BarChart3',
};

export interface ComponentTypeIconProps {
  type: ComponentType;
  size?: number;
  strokeWidth?: number;
  className?: string;
}

export function ComponentTypeIcon({ type, size = 18, strokeWidth = 1.75, className }: ComponentTypeIconProps) {
  return (
    <CuratedIcon
      name={TYPE_ICON_NAME[type] ?? 'SquareMousePointer'}
      size={size}
      strokeWidth={strokeWidth}
      className={className}
      decorative
    />
  );
}
