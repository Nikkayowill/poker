export interface AnteUpResultLine {
  net: number;
  profited: boolean;
  label: string;
}

export function anteUpResultLine(wager: number, payout: number): AnteUpResultLine {
  if (wager <= 0) {
    return { net: 0, profited: false, label: "Practice round, no Gold at stake" };
  }

  const net = payout - wager;
  if (net > 0) return { net, profited: true, label: `+${net.toLocaleString()} Gold` };
  if (net === 0) return { net, profited: false, label: "Wager returned, no change" };
  if (payout > 0) {
    return {
      net,
      profited: false,
      label: `${payout.toLocaleString()} back, ${Math.abs(net).toLocaleString()} Gold down`,
    };
  }
  return { net, profited: false, label: `−${wager.toLocaleString()} Gold` };
}
