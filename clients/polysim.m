function data = polysim_simulate(op, params, apiKey, url)
%POLYSIM_SIMULATE  Run a PolySim simulation via the Simulation API (BUILD-SPEC §3.9).
%   data = polysim_simulate('step', struct('wn',3,'zeta',0.3,'tEnd',10), apiKey)
%
%   ops: 'expr','step','bode','fft','ode'. Returns the result struct (e.g. data.xs, data.ys).
%
%   Example:
%       d = polysim_simulate('step', struct('wn',3,'zeta',0.3), 'sk_your_key');
%       plot(d.xs, d.ys); grid on; title('Step response')
    if nargin < 4 || isempty(url)
        url = 'https://www.polysimos.com/api/v1/simulate';
    end
    if nargin < 2 || isempty(params)
        params = struct();
    end
    body = params;
    body.op = op;
    opts = weboptions( ...
        'MediaType', 'application/json', ...
        'HeaderFields', {'Authorization', ['Bearer ' apiKey]}, ...
        'Timeout', 60);
    resp = webwrite(url, body, opts);
    if ~isfield(resp, 'ok') || ~resp.ok
        error('PolySim:apiError', 'Simulation failed.');
    end
    data = resp.data;
end
