import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

const UZ_MONTHS = [
  'yanvar',
  'fevral',
  'mart',
  'aprel',
  'may',
  'iyun',
  'iyul',
  'avgust',
  'sentabr',
  'oktabr',
  'noyabr',
  'dekabr',
];

export function formatDayLabel(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return `${d.getDate()} ${UZ_MONTHS[d.getMonth()]} ${d.getFullYear()}`;
}

export function dayKey(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function formatTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

export function formatShortDate(iso: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  const now = new Date();
  if (d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth() && d.getDate() === now.getDate()) {
    return formatTime(iso);
  }
  return `${String(d.getDate()).padStart(2, '0')}.${String(d.getMonth() + 1).padStart(2, '0')}.${String(d.getFullYear()).slice(-2)}`;
}

export function formatFullDate(iso: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return `${d.getDate()} ${UZ_MONTHS[d.getMonth()]} ${d.getFullYear()}`;
}

export function formatDuration(seconds: number | null): string {
  if (seconds === null || !Number.isFinite(seconds)) return '';
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
}

export function formatBytes(raw: string | number | null): string {
  if (raw === null) return '';
  const bytes = Number(raw);
  if (!Number.isFinite(bytes) || bytes <= 0) return '';
  const units = ['B', 'KB', 'MB', 'GB'];
  let idx = 0;
  let val = bytes;
  while (val >= 1024 && idx < units.length - 1) {
    val /= 1024;
    idx++;
  }
  return `${val.toFixed(idx === 0 ? 0 : 1)} ${units[idx]}`;
}

export function formatChatTypeLabel(type: string): string {
  switch (type) {
    case 'bot_chat':
      return 'Bot';
    case 'personal_chat':
      return 'Shaxsiy chat';
    case 'saved_messages':
      return 'Saqlangan xabarlar';
    case 'private_group':
      return 'Yopiq guruh';
    case 'public_group':
      return 'Ochiq guruh';
    case 'private_supergroup':
      return 'Yopiq superguruh';
    case 'public_supergroup':
      return 'Ochiq superguruh';
    case 'private_channel':
      return 'Yopiq kanal';
    case 'public_channel':
      return 'Kanal';
    default:
      return type;
  }
}

export function formatServiceActionLabel(action: string | null): string {
  switch (action) {
    case 'pin_message':
      return 'xabarni qadab qo‘ydi';
    case 'create_group':
      return 'guruh yaratdi';
    case 'invite_members':
      return 'ishtirokchi qo‘shdi';
    case 'remove_members':
      return 'ishtirokchini chiqardi';
    case 'edit_group_title':
      return 'guruh nomini o‘zgartirdi';
    case 'edit_group_photo':
      return 'guruh rasmini yangiladi';
    case 'join_group_by_link':
      return 'havola orqali qo‘shildi';
    default:
      return action ?? 'xizmat xabari';
  }
}

// Telegram's authentic 7 peer colors (avatar gradient + readable sender name tint)
const TG_PEER_COLORS = [
  { avatar: 'from-[#ff845e] to-[#d45246]', textDark: 'text-[#ff8874]', textLight: 'text-[#cc493a]', border: '#e17076' },
  { avatar: 'from-[#fcae5b] to-[#d97c2e]', textDark: 'text-[#ffb066]', textLight: 'text-[#c96e1f]', border: '#faa774' },
  { avatar: 'from-[#b580ff] to-[#7c53d8]', textDark: 'text-[#c098ff]', textLight: 'text-[#6c47c2]', border: '#a695e7' },
  { avatar: 'from-[#70d36b] to-[#3fa644]', textDark: 'text-[#7be07d]', textLight: 'text-[#2e8e38]', border: '#7bc862' },
  { avatar: 'from-[#53d2cb] to-[#269a9a]', textDark: 'text-[#63ded8]', textLight: 'text-[#1c8587]', border: '#6ec9cb' },
  { avatar: 'from-[#6ab3f3] to-[#367ec2]', textDark: 'text-[#6ab3f3]', textLight: 'text-[#2473bf]', border: '#65aadd' },
  { avatar: 'from-[#f076a6] to-[#c4457b]', textDark: 'text-[#f484b1]', textLight: 'text-[#b5376d]', border: '#ee7aae' },
];

function peerColorIndex(seed: string): number {
  let hash = 0;
  for (let i = 0; i < seed.length; i++) {
    hash = (hash * 31 + seed.charCodeAt(i)) | 0;
  }
  return Math.abs(hash) % TG_PEER_COLORS.length;
}

export function avatarGradientClass(seed: string): string {
  return TG_PEER_COLORS[peerColorIndex(seed)].avatar;
}

export function senderNameColorClass(seed: string, isDark: boolean): string {
  const c = TG_PEER_COLORS[peerColorIndex(seed)];
  return isDark ? c.textDark : c.textLight;
}

export function senderAccentHex(seed: string): string {
  return TG_PEER_COLORS[peerColorIndex(seed)].border;
}

export function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[1][0]).toUpperCase();
}
