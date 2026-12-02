import { Pressable, StyleSheet, Text, View } from "react-native";
import { MAKES, SERVICES } from "../data/mock";
import type { JobPayment, JobReport, JobRequest, TimeWindow } from "../data/types";
import { fmtAgo, fmtWindow, priceRange } from "../lib/requests";
import { fmtStamp } from "../lib/trust";
import { PaymentPill } from "./payment";
import { preexistingSummary, ReportStatusPill } from "./proof";
import { colors, fonts, radius, space } from "../theme";
import { Avatar, Button, Card, Icon, NavyCard, Row } from "./ui";

// These tags group several brands ("German" = VW, Audi, BMW...), so the model alone reads better.
const GROUPED_MAKES = new Set(["german", "korean", "gm"]);

/** "2017 Honda Civic", or "2019 Jetta" for grouped makes. */
export const carText = (
  r: Pick<JobRequest, "carYear" | "carMake" | "carModel">,
) =>
  GROUPED_MAKES.has(r.carMake)
    ? `${r.carYear} ${r.carModel}`
    : `${r.carYear} ${MAKES[r.carMake].short} ${r.carModel}`;

const initialsOf = (name: string) =>
  name
    .split(/\s+/)
    .map((p) => p[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

export function WindowLines({
  windows,
  color = colors.ink,
}: {
  windows: TimeWindow[];
  color?: string;
}) {
  return (
    <View style={{ gap: 4 }}>
      {windows.map((w) => (
        <Row key={w.start} gap={6}>
          <Icon name="clock-outline" size={15} color={color} />
          <Text style={[styles.window, { color }]}>{fmtWindow(w)}</Text>
        </Row>
      ))}
    </View>
  );
}

/** Driver view of one posted job: waiting, or accepted with the mechanic and window. */
export function RequestStatusCard({
  r,
  report,
  payment,
  onCancel,
  cancelling,
  onPress,
}: {
  r: JobRequest;
  report?: JobReport;
  payment?: JobPayment;
  onCancel?: () => void;
  cancelling?: boolean;
  onPress?: () => void;
}) {
  const s = SERVICES[r.service];
  if (r.status === "cancelled") {
    return (
      <Card style={{ gap: 10 }} onPress={onPress}>
        <Row style={{ justifyContent: "space-between" }}>
          <Text style={styles.waitText}>CANCELLED</Text>
          {payment ? <PaymentPill payment={payment} /> : null}
        </Row>
        <Text style={styles.fine}>
          {s.name} · {carText(r)} · {r.acceptedName}
        </Text>
      </Card>
    );
  }
  if (r.status === "completed") {
    return (
      <Card style={{ gap: 10 }} onPress={onPress}>
        <Row style={{ justifyContent: "space-between" }}>
          <Row gap={6}>
            <Icon name="check-circle" size={16} color={colors.ink} />
            <Text style={styles.waitText}>JOB DONE</Text>
          </Row>
          <Row gap={6}>
            {report ? <ReportStatusPill status={report.status} /> : null}
            {payment ? <PaymentPill payment={payment} /> : null}
          </Row>
        </Row>
        <Row gap={10}>
          <Icon name={s.icon as never} size={22} color={colors.brick} />
          <View style={{ flex: 1 }}>
            <Text style={styles.title}>{s.name}</Text>
            <Text style={styles.fine}>
              {carText(r)} · {r.acceptedName}
              {r.completedAt ? ` · ${fmtStamp(r.completedAt)}` : ""}
            </Text>
          </View>
          <Icon name="chevron-right" size={20} color={colors.muted} />
        </Row>
        {payment?.status === "held" ? (
          <Text style={[styles.title, { color: colors.brick }]}>Tap to confirm the job and pay {r.acceptedName?.split(" ")[0]}.</Text>
        ) : !r.rating ? (
          <Text style={styles.fine}>See the photo proof and rate {r.acceptedName?.split(" ")[0]}.</Text>
        ) : null}
      </Card>
    );
  }
  if (r.status === "in_progress") {
    return (
      <Pressable onPress={onPress} style={({ pressed }) => pressed && { opacity: 0.92 }} accessibilityRole="button">
        <NavyCard style={{ gap: 12 }}>
          <Row style={{ justifyContent: "space-between" }}>
            <Row gap={6}>
              <Icon name="wrench" size={16} color={colors.cream} />
              <Text style={styles.navyKicker}>IN PROGRESS</Text>
            </Row>
            <Text style={styles.navyFine}>
              {s.short} · {carText(r)}
            </Text>
          </Row>
          <Row gap={12}>
            <Avatar initials={initialsOf(r.acceptedName ?? "R")} tone={colors.brick} uri={r.acceptedPhotoUrl ?? undefined} size={48} />
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={styles.navyTitle}>{r.acceptedName} is on the job</Text>
              <Text style={styles.navyBody}>{r.startedAt ? `Started ${fmtStamp(r.startedAt)}` : ""}</Text>
            </View>
          </Row>
          {payment ? <PaymentPill payment={payment} small /> : null}
        </NavyCard>
      </Pressable>
    );
  }
  if (r.status === "accepted" && r.acceptedWindow) {
    return (
      <Pressable
        onPress={onPress}
        style={({ pressed }) => pressed && { opacity: 0.92 }}
        accessibilityRole="button"
      >
        <NavyCard style={{ gap: 12 }}>
          <Row style={{ justifyContent: "space-between" }}>
            <Row gap={6}>
              <Icon name="check-decagram" size={16} color={colors.cream} />
              <Text style={styles.navyKicker}>ACCEPTED</Text>
            </Row>
            <Text style={styles.navyFine}>
              {s.short} · {carText(r)}
            </Text>
          </Row>
          <Row gap={12}>
            <Avatar
              initials={initialsOf(r.acceptedName ?? "R")}
              tone={colors.brick}
              uri={r.acceptedPhotoUrl ?? undefined}
              size={48}
            />
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={styles.navyTitle}>Accepted by {r.acceptedName}</Text>
              <Text style={styles.navyBody}>
                Arriving between {fmtWindow(r.acceptedWindow)}
              </Text>
            </View>
          </Row>
          <Row gap={6}>
            <Icon
              name="shield-check-outline"
              size={14}
              color={colors.mutedOnNavy}
            />
            <Text style={styles.navyFine}>
              ID and ASE verified by the REVO team · {r.location}
            </Text>
          </Row>
          <Row style={{ justifyContent: "space-between" }}>
            <PaymentPill payment={payment} small />
            {payment?.status !== "held" ? <Text style={styles.navyBody}>Add your card to hold the payment</Text> : null}
          </Row>
        </NavyCard>
      </Pressable>
    );
  }
  return (
    <Card style={{ gap: 12 }} onPress={onPress}>
      <Row style={{ justifyContent: "space-between" }}>
        <View style={styles.waitPill}>
          <Icon name="timer-sand" size={14} color={colors.ink} />
          <Text style={styles.waitText}>WAITING FOR A MECHANIC</Text>
        </View>
        <Text style={styles.fine}>Posted {fmtAgo(r.createdAt)}</Text>
      </Row>
      <Row gap={10}>
        <Icon name={s.icon as never} size={22} color={colors.brick} />
        <View style={{ flex: 1 }}>
          <Text style={styles.title}>{s.name}</Text>
          <Text style={styles.fine}>
            {carText(r)} · {r.location}
          </Text>
        </View>
      </Row>
      <WindowLines windows={r.windows} />
      <Text style={styles.fine}>
        Verified Revivors nearby can see this. The first to accept gets it and
        arrives in your window.
      </Text>
      {onCancel ? (
        <Button
          title="Cancel request"
          variant="outline"
          small
          loading={cancelling}
          onPress={onCancel}
        />
      ) : null}
    </Card>
  );
}

/** Revivor job board card. */
/** What a job is worth to this Revivor: their own listed price, or the typical range if they don't list it. */
export interface JobPrice {
  min: number;
  max: number;
  own: boolean;
}

export function BoardCard({
  r,
  specialty,
  price,
  onAccept,
}: {
  r: JobRequest;
  specialty: boolean;
  price: JobPrice;
  onAccept: () => void;
}) {
  const s = SERVICES[r.service];
  return (
    <Card style={[{ gap: 12 }, specialty && styles.match]}>
      <Row style={{ justifyContent: "space-between" }}>
        {specialty ? (
          <View style={styles.matchPill}>
            <Icon name="star-four-points" size={12} color={colors.cream} />
            <Text style={styles.matchText}>
              YOUR SPECIALTY: {MAKES[r.carMake].short.toUpperCase()}
            </Text>
          </View>
        ) : (
          <Text style={styles.kicker}>
            {MAKES[r.carMake].short.toUpperCase()}
          </Text>
        )}
        <Text style={styles.fine}>{fmtAgo(r.createdAt)}</Text>
      </Row>
      <Row gap={10}>
        <Icon name={s.icon as never} size={24} color={colors.brick} />
        <View style={{ flex: 1 }}>
          <Text style={styles.title}>{s.name}</Text>
          <Text style={styles.body}>{carText(r)}</Text>
        </View>
        <View style={{ alignItems: "flex-end" }}>
          <Text style={styles.price}>{priceRange(price)}</Text>
          <Text style={styles.priceLabel}>
            {price.own ? "YOUR PRICE" : "TYPICAL"}
          </Text>
        </View>
      </Row>
      <Row gap={6}>
        <Icon name="map-marker-outline" size={15} color={colors.muted} />
        <Text style={styles.fine}>
          {r.location}
          {r.distanceMiles != null ? ` · ${r.distanceMiles} mi away` : ""}
        </Text>
      </Row>
      <View style={styles.windows}>
        <Text style={styles.kicker}>CAR AVAILABLE</Text>
        <WindowLines windows={r.windows} />
      </View>
      <Button title="Accept" icon="check" onPress={onAccept} />
    </Card>
  );
}

/** Revivor: a job I accepted (or started). Shows the driver's sign-off and the next step. */
export function AcceptedRow({ r, payment, onPress }: { r: JobRequest; payment?: JobPayment; onPress: () => void }) {
  const next = r.status === "in_progress" ? "FINISH JOB" : "START JOB";
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [styles.accepted, pressed && { opacity: 0.92 }]} accessibilityRole="button">
      <Row gap={12} style={{ alignItems: "flex-start" }}>
        <Icon name={SERVICES[r.service].icon as never} size={22} color={colors.cream} />
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={styles.navyTitle}>
            {SERVICES[r.service].short} · {carText(r)}
          </Text>
          <Text style={styles.navyBody}>
            {r.status === "in_progress" && r.startedAt
              ? `Started ${fmtStamp(r.startedAt)}`
              : r.acceptedWindow
                ? `Arrive ${fmtWindow(r.acceptedWindow)}`
                : ""}
          </Text>
          <Text style={styles.navyFine}>
            {r.driverName} · {r.location}
            {r.locationNote ? ` · ${r.locationNote}` : ""}
          </Text>
        </View>
      </Row>
      <Row gap={6} style={styles.signoff}>
        <Icon name={r.preexisting ? "clipboard-check-outline" : "timer-sand"} size={14} color={colors.cream} />
        <Text style={[styles.navyFine, { flex: 1, color: colors.cream }]}>{preexistingSummary(r.preexisting)}</Text>
      </Row>
      <Row style={{ justifyContent: "space-between" }} gap={4}>
        {r.driverId ? <PaymentPill payment={payment} small /> : <View />}
        <Row gap={4}>
          <Text style={styles.next}>{next}</Text>
          <Icon name="chevron-right" size={18} color={colors.cream} />
        </Row>
      </Row>
    </Pressable>
  );
}

/** Revivor: a job I finished, with any problem report on it. */
export function DoneRow({ r, report, payment, onPress }: { r: JobRequest; report?: JobReport; payment?: JobPayment; onPress: () => void }) {
  const waiting = report?.status === "reported";
  return (
    <Card style={[{ gap: 8 }, waiting && styles.match]} onPress={onPress}>
      <Row gap={10}>
        <Icon name={SERVICES[r.service].icon as never} size={20} color={colors.brick} />
        <View style={{ flex: 1 }}>
          <Text style={styles.title}>
            {SERVICES[r.service].short} · {carText(r)}
          </Text>
          <Text style={styles.fine}>
            {r.driverName}
            {r.status === "cancelled" ? " · Cancelled by the driver" : r.completedAt ? ` · Finished ${fmtStamp(r.completedAt)}` : ""}
            {r.rating ? ` · ${r.rating}★` : ""}
          </Text>
        </View>
        {report ? <ReportStatusPill status={report.status} /> : payment ? <PaymentPill payment={payment} /> : <Icon name="chevron-right" size={20} color={colors.muted} />}
      </Row>
      {waiting ? <Text style={[styles.fine, { color: colors.brick }]}>Problem reported. Respond by {fmtStamp(report.respondBy)}.</Text> : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  title: { fontFamily: fonts.bold, fontSize: 15.5, color: colors.ink },
  body: { fontFamily: fonts.medium, fontSize: 13.5, color: colors.ink },
  fine: {
    fontFamily: fonts.medium,
    fontSize: 12.5,
    color: colors.muted,
    lineHeight: 17,
  },
  kicker: {
    fontFamily: fonts.bold,
    fontSize: 10.5,
    letterSpacing: 1,
    color: colors.muted,
  },
  window: { fontFamily: fonts.semibold, fontSize: 13.5 },
  price: { fontFamily: fonts.extrabold, fontSize: 18, color: colors.ink },
  priceLabel: {
    fontFamily: fonts.bold,
    fontSize: 9.5,
    letterSpacing: 0.8,
    color: colors.muted,
  },
  windows: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    padding: space.md,
    gap: 6,
  },
  waitPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: colors.creamDeep,
    borderRadius: radius.pill,
    paddingHorizontal: 10,
    height: 26,
  },
  waitText: {
    fontFamily: fonts.bold,
    fontSize: 10.5,
    letterSpacing: 0.8,
    color: colors.ink,
  },
  match: { borderWidth: 2, borderColor: colors.brick },
  matchPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    backgroundColor: colors.brick,
    borderRadius: radius.pill,
    paddingHorizontal: 10,
    height: 24,
  },
  matchText: {
    fontFamily: fonts.bold,
    fontSize: 10,
    letterSpacing: 0.8,
    color: colors.cream,
  },
  navyKicker: {
    fontFamily: fonts.bold,
    fontSize: 11,
    letterSpacing: 1,
    color: colors.cream,
  },
  navyTitle: { fontFamily: fonts.bold, fontSize: 15, color: colors.cream },
  navyBody: { fontFamily: fonts.semibold, fontSize: 13.5, color: colors.cream },
  navyFine: {
    fontFamily: fonts.medium,
    fontSize: 12,
    color: colors.mutedOnNavy,
  },
  accepted: {
    backgroundColor: colors.navy,
    borderRadius: radius.lg,
    padding: space.lg,
    gap: 10,
  },
  signoff: {
    backgroundColor: "rgba(255,252,215,0.08)",
    borderRadius: radius.sm,
    paddingHorizontal: 10,
    paddingVertical: 8,
    alignItems: "flex-start",
  },
  next: { fontFamily: fonts.display, fontSize: 11, letterSpacing: 1, color: colors.cream },
});
