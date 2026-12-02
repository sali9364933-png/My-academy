import { useEffect, useRef } from 'react';
import { useLocation } from 'react-router-dom';
import { recordSiteVisit } from '../services/firestoreService';
import {
  detectVisitorDeviceInfo,
  generateVisitId,
  getOrCreateVisitorKey,
} from '../utils/deviceInfo';

const SESSION_VISIT_KEY = 'mda_visit_id';

export function VisitTracker() {
  const location = useLocation();
  const recordedRef = useRef(false);

  useEffect(() => {
    if (recordedRef.current) return;

    // Skip recording internal admin-only direct landings so public/student traffic stays accurate
    if (location.pathname.startsWith('/admin')) {
      return;
    }

    try {
      const existingSessionVisit = window.sessionStorage.getItem(SESSION_VISIT_KEY);
      if (existingSessionVisit) {
        recordedRef.current = true;
        return;
      }
    } catch {
      // Ignore storage access errors in private mode
    }

    recordedRef.current = true;
    const visitId = generateVisitId();
    const visitorKey = getOrCreateVisitorKey();
    const landingPath = (location.pathname || '/').slice(0, 120);

    try {
      window.sessionStorage.setItem(SESSION_VISIT_KEY, visitId);
    } catch {
      // Ignore storage access errors
    }

    const timer = window.setTimeout(() => {
      void (async () => {
        const device = await detectVisitorDeviceInfo();
        await recordSiteVisit({
          visitId,
          visitorKey,
          deviceName: device.deviceName,
          deviceType: device.deviceType,
          os: device.os,
          browser: device.browser,
          path: landingPath,
        });
      })();
    }, 350);

    return () => window.clearTimeout(timer);
  }, [location.pathname]);

  return null;
}
