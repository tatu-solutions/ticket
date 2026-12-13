import {
  AlertCircle,
  AppWindow,
  Award,
  BarChart3,
  BookOpen,
  Briefcase,
  Bug,
  Building,
  Building2,
  Calendar,
  CheckCircle,
  ClipboardList,
  Clock,
  Cloud,
  Code,
  Cog,
  Cpu,
  CreditCard,
  Database,
  Download,
  File,
  FileText,
  Folder,
  FolderOpen,
  Globe,
  HardDrive,
  Headphones,
  HelpCircle,
  Home,
  Inbox,
  Info,
  Key,
  Laptop,
  Layers,
  LifeBuoy,
  Link2,
  Lock,
  Mail,
  MessageSquare,
  Monitor,
  Network,
  Package,
  Phone,
  Printer,
  RefreshCw,
  RotateCcw,
  Search,
  Server,
  Settings,
  Shield,
  ShoppingCart,
  Smartphone,
  Star,
  Tag,
  Terminal,
  Ticket,
  Truck,
  Upload,
  User,
  UserCheck,
  UserPlus,
  Users,
  Video,
  Wifi,
  Wrench,
  Zap,
} from 'lucide-react';

const ICON_REGISTRY = {
  AlertCircle,
  AppWindow,
  Award,
  BarChart3,
  BookOpen,
  Briefcase,
  Bug,
  Building,
  Building2,
  Calendar,
  CheckCircle,
  ClipboardList,
  Clock,
  Cloud,
  Code,
  Cog,
  Cpu,
  CreditCard,
  Database,
  Download,
  File,
  FileText,
  Folder,
  FolderOpen,
  Globe,
  HardDrive,
  Headphones,
  HelpCircle,
  Home,
  Inbox,
  Info,
  Key,
  Laptop,
  Layers,
  LifeBuoy,
  Link2,
  Lock,
  Mail,
  MessageSquare,
  Monitor,
  Network,
  Package,
  Phone,
  Printer,
  RefreshCw,
  RotateCcw,
  Search,
  Server,
  Settings,
  Shield,
  ShoppingCart,
  Smartphone,
  Star,
  Tag,
  Terminal,
  Ticket,
  Truck,
  Upload,
  User,
  UserCheck,
  UserPlus,
  Users,
  Video,
  Wifi,
  Wrench,
  Zap,
};

/**
 * Componente para renderizar ícones dinamicamente (tree-shakeable, sem import *).
 */
const DynamicIcon = ({ icon, className = 'w-6 h-6', fallback = 'FolderOpen' }) => {
  if (!icon) {
    const FallbackIcon = ICON_REGISTRY[fallback] || FolderOpen;
    return <FallbackIcon className={className} />;
  }

  if (/\p{Emoji}/u.test(icon) && icon.length <= 4) {
    return <span className="text-xl">{icon}</span>;
  }

  const normalizedName = String(icon)
    .split(/[-_\s]/)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
    .join('');

  const IconComponent = ICON_REGISTRY[normalizedName] || ICON_REGISTRY[icon];

  if (IconComponent) {
    return <IconComponent className={className} />;
  }

  const FallbackIcon = ICON_REGISTRY[fallback] || FolderOpen;
  return <FallbackIcon className={className} />;
};

export default DynamicIcon;
