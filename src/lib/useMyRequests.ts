import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import type { JobPayment, JobReport, JobRequest } from '../data/types';
import { errText } from './notify';
import { fetchPayments } from './payments';
import { fetchMyRequests } from './requests';
import { fetchReportsByJob } from './trust';

const POLL_MS = 5000;

/** Driver: my jobs with their payment and report, refreshed while the screen is open. */
export function useMyRequests() {
  const [requests, setRequests] = useState<JobRequest[]>([]);
  const [payments, setPayments] = useState<Record<string, JobPayment>>({});
  const [reports, setReports] = useState<Record<string, JobReport>>({});
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const [reqs, pays, reps] = await Promise.all([fetchMyRequests(), fetchPayments(), fetchReportsByJob()]);
      // Cancelled jobs matter only when a payment was released.
      setRequests(reqs.filter((r) => r.status !== 'cancelled' || pays[r.id]));
      setPayments(pays);
      setReports(reps);
      setError(null);
    } catch (e) {
      setError(errText(e));
    } finally {
      setLoaded(true);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      load();
      const t = setInterval(load, POLL_MS);
      return () => clearInterval(t);
    }, [load]),
  );
  return { requests, payments, reports, loaded, error, load };
}
