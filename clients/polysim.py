"""PolySim Simulation API — Python / Jupyter client (BUILD-SPEC §3.9).

Run simulations programmatically; pair with matplotlib for the "Jupyter plugin" workflow.
No third-party dependencies (uses the standard library).

    from polysim import PolySim
    ps = PolySim("sk_your_key")
    d = ps.step(wn=3, zeta=0.3, tEnd=10)
    import matplotlib.pyplot as plt
    plt.plot(d["xs"], d["ys"]); plt.show()
"""

import json
import urllib.request

DEFAULT_URL = "https://www.polysimos.com/api/v1/simulate"


class PolySim:
    def __init__(self, api_key, url=DEFAULT_URL):
        self.api_key = api_key
        self.url = url

    def simulate(self, op, **params):
        body = json.dumps({"op": op, **params}).encode("utf-8")
        req = urllib.request.Request(
            self.url,
            data=body,
            headers={
                "content-type": "application/json",
                "authorization": "Bearer " + self.api_key,
            },
        )
        with urllib.request.urlopen(req) as r:
            payload = json.loads(r.read().decode("utf-8"))
        if not payload.get("ok"):
            raise RuntimeError(payload.get("error", "simulation failed"))
        return payload["data"]

    def expr(self, expr, lo=0, hi=10, n=400, var="x"):
        return self.simulate("expr", expr=expr, lo=lo, hi=hi, n=n, var=var)

    def step(self, wn, zeta, tEnd=10, n=500):
        return self.simulate("step", wn=wn, zeta=zeta, tEnd=tEnd, n=n)

    def bode(self, wn, zeta):
        return self.simulate("bode", wn=wn, zeta=zeta)

    def fft(self, signal, sampleRate=None):
        return self.simulate("fft", signal=list(signal), sampleRate=sampleRate)

    def ode(self, f, y0, tEnd=10, dt=0.01):
        return self.simulate("ode", f=f, y0=y0, tEnd=tEnd, dt=dt)
