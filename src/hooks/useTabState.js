import { useState } from 'react';
import { useRouter, usePathname, useSearchParams } from 'next/navigation';

/**
 * Custom React hook that syncs a tab state value with a URL query parameter
 * without triggering a full Next.js route navigation.
 *
 * @param {string} key - Query parameter key (e.g. "tab").
 * @param {string} defaultValue - Fallback tab value if the query param is absent.
 * @returns {[string, (newTab: string) => void]} Active tab value and setter.
 */
export function useTabState(key, defaultValue) {
    const router = useRouter();
    const pathname = usePathname();
    const searchParams = useSearchParams();
    
    const [activeTab, setLocalTab] = useState(searchParams.get(key) || defaultValue);

    const setActiveTab = (newTab) => {
        setLocalTab(newTab);
        const params = new URLSearchParams(searchParams.toString());
        params.set(key, newTab);
        // Update URL in-place to avoid re-running Server Components.
        window.history.replaceState(null, '', `${pathname}?${params.toString()}`);
    };
    
    return [activeTab, setActiveTab];
}
