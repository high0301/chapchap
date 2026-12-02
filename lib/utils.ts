import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

/** shadcn/ui 의 className 합치기. 뒤에 온 Tailwind 클래스가 앞의 같은 종류를 덮어쓴다. */
export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}
