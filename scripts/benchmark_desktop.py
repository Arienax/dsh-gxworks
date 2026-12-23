# Copyright 2026 Arienax
# SPDX-License-Identifier: AGPL-3.0-only
# dsh-gxworks by Arienax. See LICENSE and ADDITIONAL-TERMS.md (AGPLv3 Section 7).
"""Run the installed Windows Desktop engine and the plugin with synthetic MCP operations."""

import argparse
import json
import os
from pathlib import Path
import sys
import tempfile
import threading
import time
from statistics import median
from http.server import BaseHTTPRequestHandler, HTTPServer
from urllib.error import HTTPError
from urllib.request import Request, urlopen

PLUGIN = Path(__file__).resolve().parents[1]
BUDGET = 128000
REVIEW_TASK = 'Compare two approaches for the sample counter.'
CHOICE = dict(draft_id='example', approach_id='counter', parameter_answers={'limit': '20'})


def tasks():
    from scripts.benchmark_mcp_discovery import CASES
    # Exercised by the local scripted responder only, outside live measurements.
    draft = dict(draft_id='example', user_requirement=REVIEW_TASK, review=dict(
        summary='Counter', approaches=[dict(name='Counter', approach_id='counter')],
        parameters=[dict(name='Limit', id='limit', required=True, value='')]))
    return {**CASES, 'desktop_review': ([REVIEW_TASK] * 3, [
        ('get_design_context', {'user_requirement': REVIEW_TASK}, {}),
        ('propose_design_plan', {}, draft),
        ('confirm_design_plan', CHOICE, {}),
        ('get_generation_context', {'workflow': 'direct_generation', 'user_requirement': REVIEW_TASK}, {}),
    ])}


def load_agent(root):
    os.environ['GXW2_KNOWLEDGE_MODE'] = 'references_only'
    sys.path[:0] = [str(root / 'src'), str(root)]


def observations():
    # The desktop MCP client validates structured results against outputSchema.
    # Keep identical data for direct calls and the compact envelope.
    from scripts.benchmark_mcp_discovery import OUTPUT
    inspected = dict(gx3_ref='gx3-demo-19', cpu='R04CPU', status='inspected',
                     analysis_state=dict(status='checked', reasons=[], total_reasons=0),
                     evidence_boundary=[], offset=0, next_offset=None, truncated=False)
    compiled = dict(status='passed', code=None, output_path=OUTPUT, gx3_ref='gx3-ready',
        compile=dict(status='passed', compiled_before=False, compiled_after=True, errors=0,
                     warnings=0, check_warnings=0, check_program_enabled=True),
        cold_reopen=dict(status='passed', compiled=True, cpu='R04CPU', pous=['MAIN'],
                         comment_visibility=dict(status='skipped', requested=0, read=0, matched=0)),
        static_diagnostics=dict(dialect='gx3_strict', error_count=0, warning_count=0,
                                unverified_count=0, truncated=False, diagnostics=[], checked_blocks=1),
        evidence_boundary=[], next_actions=[])
    return {
        'inspect_gxw_project': dict(cpu_menu='FX3U', programs=['MAIN'], write_backend='offline', native_required=False),
        'list_gxworks2_sessions': dict(gx_works2_installed=True, gx_works2_executable=None, selection_status='candidate',
                                      sessions=[dict(session_id='window-72', project_open=True)]),
        'read_gxworks2_snapshot': dict(cpu_menu='FX3U', plc_model='FX3U', program_name='MAIN', coverage={},
                                       step_width=None, editable=False, read_at='2026-12-12T00:00:00Z'),
        'get_operation_status': dict(version_id='v0007', runs=[dict(run_id=i, status='passed') for i in ('run-a','run-b')]),
        'inspect_gx3_project': dict(**inspected, compile_state='compiled', dirty_rung_count=0, archive_format='zip',
            visible_member_count=1, unit_id=1, target_platform='gx3', sources=[], total_sources=0, languages=[],
            execution_programs=[], total_execution_programs=0, counts=None, xref_summary_by_language={}, next_actions=[]),
        'trace_gx3_device': dict(**inspected, device='Y3', comment=None, xref_counts_by_language={},
                                 target_references={}, writer_count=0, writers=[], unresolved_path_count=0),
        'get_gx3_compile_status': dict(request=dict(request_key='release-17', task_id='test', state='completed',
            replayed=True, cpu='R04CPU', save_output_path=OUTPUT), result=compiled,
            scenario=dict(scenario_id='restart', observation={'Y3': 0})),
        'compile_gx3_project': compiled,
    }


def validated_steps(cases, tools):
    from jsonschema import Draft202012Validator
    extras = observations()
    validated = {}
    for key, (_, steps) in cases.items():
        validated[key] = []
        for name, args, source in steps:
            data = {**source, **extras.get(name, {})}
            schema = tools[name].output_schema
            if schema:
                Draft202012Validator(schema).validate(dict(ok=True, tool=name, data=data))
            validated[key].append((name, args, data))
    return validated


def serve(root, sandbox):
    """The MCP server has real tools/list and discovery. No engineering dispatch."""
    load_agent(root)
    import anyio
    from mcp.server.stdio import stdio_server
    from scripts.benchmark_mcp_discovery import SimulatedOperations
    from application.engineering_session import EngineeringSession
    from integrations.mcp.local_adapter import LocalMCPToolAdapter
    from integrations.mcp.server import _create_adapter_server, LOCAL_SERVER_INSTRUCTIONS

    parser = argparse.ArgumentParser()
    parser.add_argument('--local', action='store_true', required=True)
    parser.add_argument('--read-budget-tokens', type=int, required=True)
    parser.add_argument('--tool-mode', default='direct', choices=['direct', 'compact'])
    args = parser.parse_args()
    assert args.read_budget_tokens == BUDGET

    class BenchAdapter(SimulatedOperations):
        read_budget_tokens = BUDGET
        question = None

        def call_tool(self, name, arguments, call_id, *, read_budget_tokens=None):
            case, number = json.loads((sandbox / 'case.json').read_text())
            if number != self.question:
                self.question = number
                self.steps = self.cases[case]
                self.index, self.errors, self.actions = 0, 0, []
            if self.index == len(self.steps):
                from integrations.mcp.tool_adapter import _error
                from agent_runtime.messages import ToolCall
                return _error(ToolCall(call_id, name, {}), 'DONE', 'Task already completed.')
            result = super().call_tool(name, arguments, call_id)
            if not result.is_error:
                result = result.model_copy(update={'structured_content': json.loads(result.content[0].text)})
            (sandbox / 'score.json').write_text(json.dumps(dict(
                number=number, operations=self.actions, errors=self.errors, missing=len(self.steps)-self.index)))
            return result

    async def run():
        with EngineeringSession(sandbox / 'space', state_dir=sandbox / 'state') as session:
            catalog = LocalMCPToolAdapter(session, read_budget_tokens=BUDGET).list_tools()
            definitions = [t.model_dump(by_alias=True, mode='json', exclude_none=True) for t in catalog]
        adapter = BenchAdapter(definitions, [])
        adapter.cases = validated_steps(tasks(), adapter.tools)
        server = _create_adapter_server(adapter, LOCAL_SERVER_INSTRUCTIONS, mode='local', tool_mode=args.tool_mode)
        async with stdio_server() as (incoming, outgoing):
            await server.run(incoming, outgoing, server.create_initialization_options())
    anyio.run(run)


def counts(usage):
    total = usage.get('prompt_tokens', usage.get('input_tokens'))
    cached = usage.get('prompt_cache_hit_tokens')
    if cached is None:
        cached = (usage.get('prompt_tokens_details') or usage.get('input_tokens_details') or {}).get('cached_tokens')
    if cached is None:
        cached = usage.get('cache_read_input_tokens')
    return dict(input=total, cached=cached, output=usage.get('completion_tokens', usage.get('output_tokens')))


class Meter(BaseHTTPRequestHandler):
    """Measure raw provider usage without persisting requests, secrets or text."""

    def log_message(self, *args):
        pass

    def do_POST(self):
        server = self.server
        if self.path != '/v1/chat/completions' or self.headers.get('Authorization') != 'Bearer ' + server.token:
            self.send_error(403)
            return
        data = json.loads(self.rfile.read(int(self.headers['Content-Length'])))
        tools = data.get('tools') or []
        names = {t['function']['name'] for t in tools}
        if not names or not all(name.startswith('mcp__gxworks__') for name in names):
            self.send_error(400, 'Unexpected tool set')
            return
        if (server.mode == 'compact') != ('mcp__gxworks__gxworks_discover' in names):
            self.send_error(400, 'Wrong tool mode')
            return
        row = dict(tools=len(tools), input=None, cached=None, output=None)
        server.rows.append(row)
        if len(server.rows) > 10:
            self.send_error(400, 'Request limit')
            return
        if server.live:
            data['stream_options'] = {**(data.get('stream_options') or {}), 'include_usage': True}
            data['reasoning_effort'] = 'high'
            request = Request(server.endpoint, data=json.dumps(data, ensure_ascii=False).encode(),
                              headers={'Authorization': 'Bearer ' + server.key, 'Content-Type': 'application/json'})
            try:
                with urlopen(request, timeout=150) as source:
                    body = source.read()
            except HTTPError as error:
                row['status'] = error.code
                self.send_error(error.code)
                return
            for line in body.splitlines():
                if not line.startswith(b'data:') or not line[5:].strip().startswith(b'{'):
                    continue
                usage = json.loads(line[5:]).get('usage')
                if usage:
                    row.update(counts(usage))
        else:
            body = scripted_reply(server, data['model'], data['messages'])
        self.send_response(200)
        self.send_header('Content-Type', 'text/event-stream')
        self.send_header('Content-Length', str(len(body)))
        self.end_headers()
        self.wfile.write(body)


def scripted_reply(server, model, messages):
    """Offline transport check. Does not synthesize token counts."""
    index = len(server.rows) - 1
    name = 'get_operation_status'
    args = {'version_id': 'v0007', 'run_ids': ['run-a', 'run-b'], 'required_checks': ['simulator2']}
    plan = [(name, args)] if server.mode == 'direct' else [
        ('gxworks_discover', {'name': name}), ('gxworks_read', {'name': name, 'arguments': args})]
    if server.case == 'desktop_review':
        plan = [('get_design_context', {'user_requirement': 'model summary'}),
                ('propose_design_plan', {}), ('confirm_design_plan', CHOICE),
                ('get_generation_context', {'workflow': 'direct_generation'})]
        if server.mode == 'compact':
            plan = [('gxworks_read' if tool == 'get_generation_context' else 'gxworks_apply',
                     {'name': tool, 'arguments': inner}) for tool, inner in plan]
        if index == 2:
            # Verify what Desktop actually delivered to the model after the panel.
            data = json.loads(messages[-1]['content'])['data']
            action = data['next_actions'][0]
            assert data['approved'] and action['tool'].removeprefix('mcp__gxworks__') == plan[index][0]
            assert action['arguments'] == plan[index][1]
    if index < len(plan):
        tool, arguments = plan[index]
        delta = {'tool_calls': [{'index': 0, 'id': f'call_{index}', 'type': 'function',
                 'function': {'name': 'mcp__gxworks__' + tool, 'arguments': json.dumps(arguments)}}]}
        finish = 'tool_calls'
    else:
        delta, finish = {'content': 'Done'}, 'stop'
    rows = [dict(id='chatcmpl-bench', object='chat.completion.chunk', created=1, model=model,
                 choices=[dict(index=0, delta=d, finish_reason=reason)])
            for d, reason in [({'role': 'assistant'}, None), (delta, None), ({}, finish)]]
    return (''.join('data: ' + json.dumps(row) + '\n\n' for row in rows) + 'data: [DONE]\n\n').encode()


def desktop(mode, sandbox, meter, agent):
    from integrations.dsh_runtime.runtime import _windows_desktop_bin, _desktop_launch_args, _DISABLED_ROWS
    from integrations.dsh_runtime.vendor.deepseek_harness import DeepSeekHarness, DeepSeekHarnessConfig
    cli = _windows_desktop_bin()
    if not cli:
        raise RuntimeError('DeepSeek Harness Desktop is required')
    # Use the source launcher with a temporary entry point that can never call a real PLC tool.
    entry = sandbox / 'scripts' / 'mcp_entry.py'
    entry.parent.mkdir()
    entry.write_text("import sys\nfrom pathlib import Path\n"
                     f"sys.path.insert(0, {str(PLUGIN / 'scripts')!r})\n"
                     "from benchmark_desktop import serve\n"
                     f"serve(Path({str(agent)!r}), Path({str(sandbox)!r}))\n", encoding='utf-8')
    ready = sandbox / 'ready.mjs'
    ready.write_text("""
export const name = 'gxworks-benchmark'
export const inject = ['tools', 'mcpManager']
export async function apply(ctx, config) {
  if (config.offline) {
    ctx.provide('userQuestions', { async ask({ questions: [choice, parameter] }) {
      return { answers: [{ id: choice.id, selected: [choice.options[0].label] }, { id: parameter.id, custom: '20' }] }
    } })
  }
  const target = config.mode === 'compact' ? 'gxworks_discover' : 'get_current_project'
  for (let i = 0; i < 300; i++) {
    if (ctx.tools.get('mcp__gxworks__' + target)) {
      ctx.provide('gxworksReady', true)
      return
    }
    await new Promise(resolve => setTimeout(resolve, 100))
  }
  throw new Error('GXWorks MCP startup timed out')
}
""", encoding='utf-8')
    patch = sandbox / 'desktop.patch.yml'
    patch.write_text(json.dumps([
        *({'id': key, 'disabled': True} for key in (*_DISABLED_ROWS, 'mcp-resources')),
        {'id': 'sdk-jsonrpc-server', 'inject': ['sdkAppStartup', 'loader', 'gxworksReady']},
        {'insert': [
            {'id': 'bench-provider', 'name': '@deepseek-ai/dsh-llm-pi-ai',
             'config': {'providers': {'bench': {'api': 'openai-completions', 'apiKeyEnv': 'BENCH_LOCAL_KEY',
                  'baseURL': f'http://127.0.0.1:{meter.server_port}/v1',
                  'models': [{'id': meter.model, 'contextWindow': 1000000}],
                  'compat': {'supportsStore': False}}}}},
            {'id': 'mcp-manager', 'name': '@deepseek-ai/dsh-mcp-manager'},
            {'id': 'gxworks', 'name': (PLUGIN / 'index.mjs').as_uri(),
             'config': {'runtime': {'mode': 'source', 'sourcePath': str(sandbox), 'toolMode': mode}}},
            {'id': 'bench-ready', 'name': ready.as_uri(), 'config': {'mode': mode, 'offline': not meter.live}},
        ]},
    ]), encoding='utf8')
    home = sandbox / 'home'
    home.mkdir()
    config = DeepSeekHarnessConfig(provider='bench', model=meter.model, cwd=str(sandbox),
        dsh_bin=str(cli), profile='sdk-minimal', patches=(str(patch),), dsh_home=str(home),
        initialize_timeout_seconds=50, shutdown_timeout_seconds=12,
        env={'ELECTRON_RUN_AS_NODE': '1', 'DSH_TELEMETRY_DISABLED': '1', 'DSH_HOME': str(home),
             'PYTHONNOUSERSITE': '1', 'PYTHONDONTWRITEBYTECODE': '1', 'BENCH_LOCAL_KEY': meter.token,
             'DSH_SYSTEM_PROMPT': 'Use the available GXWorks tools. Call one at a time and wait for its result. '
             'Operation names and via in tool results use the mcp__gxworks__ namespace. '
             'Keep inner operation names unprefixed. Finish with a short reply after completing the required steps.'})
    launch = _desktop_launch_args(cli, patch)
    if not launch:
        raise RuntimeError('Cannot locate the Desktop SDK entry point')
    return DeepSeekHarness(config, _launch_args=launch)


def run(meter, args, output):
    from scripts.benchmark_mcp_discovery import CASES
    import secrets
    meter.token = secrets.token_hex(20)
    meter.model = 'offline'
    meter.live = args.live
    if args.live:
        from model_runtime.provider import get_active_provider
        provider = get_active_provider()
        runtime = provider._runtime_profile()
        if runtime.adapter != 'openai_compatible':
            raise ValueError('Select a Chat Completions provider')
        meter.model = runtime.model
        meter.endpoint = runtime.endpoint.rstrip('/') + '/chat/completions'
        meter.key = provider.api_key
    cases = args.case or list(CASES)
    if set(cases) - CASES.keys():
        raise ValueError('Unknown benchmark case')
    questions = ([(key, lang) for key in cases for lang in args.languages] if args.live
                 else [('gx2_receipt', 'zh'), ('desktop_review', 'en')])
    scenarios = tasks()
    for mode in args.mode:
        meter.mode = mode
        with tempfile.TemporaryDirectory(prefix='gxw-dsh-') as tmp:
            sandbox = Path(tmp)
            sdk = desktop(mode, sandbox, meter, args.agent_root)
            try:
                sdk.start()
                for number, (case, language) in enumerate(questions, 1):
                    (sandbox / 'case.json').write_text(json.dumps([case, number]))
                    meter.rows = []
                    meter.case = case
                    prompt = scenarios[case][0][('zh','ja','en').index(language)]
                    start = time.monotonic()
                    answer = sdk.run(prompt)
                    score_file = sandbox / 'score.json'
                    score = json.loads(score_file.read_text()) if score_file.exists() else {}
                    if score.get('number') != number:
                        score = dict(operations=[], missing=len(scenarios[case][1]))
                    calls = [e['data'].get('name') for e in answer.events if e.get('type') == 'tool/call']
                    failures = sum(bool(e['data'].get('error') or e['data'].get('message', {}).get('isError'))
                                   for e in answer.events if e.get('type') == 'tool/result')
                    result = dict(mode=mode, case=case, language=language, model=meter.model,
                                  elapsed_ms=round((time.monotonic()-start)*1000),
                                  finish=answer.finish_reason, requests=meter.rows,
                                  tools_called=calls, tool_errors=failures, **score)
                    print(json.dumps(result, ensure_ascii=False), flush=True)
                    if output:
                        print(json.dumps(result, ensure_ascii=False), file=output, flush=True)
                    turns = 5 if case == 'desktop_review' else (2 if mode == 'direct' else 3)
                    if not args.live and (failures or score['missing'] or len(meter.rows) != turns):
                        raise RuntimeError('Desktop transport check failed')
            finally:
                sdk.close()


def summarize(path):
    rows = [json.loads(line) for line in path.read_text(encoding='utf8').splitlines()]
    groups = {mode: [r for r in rows if r['mode'] == mode] for mode in ('direct', 'compact')}

    def metrics(group):
        calls = [q for r in group for q in r['requests']]
        measured = [q for q in calls if all(type(q.get(k)) is int for k in ('input', 'cached', 'output'))]
        total = sum(q['input'] for q in measured)
        hits = sum(q['cached'] for q in measured)
        return dict(tasks=len(group), completed=sum(not r['missing'] and r['finish'] == 'completed' for r in group),
                    requests=len(calls), measured_requests=len(measured), input_tokens=total, cached_tokens=hits,
                    uncached_tokens=total-hits, output_tokens=sum(q['output'] for q in measured),
                    cache_hit_percent=round(100 * hits / total, 3) if total else None,
                    zero_cache_requests=sum(q['cached'] == 0 for q in measured),
                    tool_calls=sum(len(r['tools_called']) for r in group),
                    tool_errors=sum(r['tool_errors'] for r in group),
                    missing_steps=sum(r['missing'] for r in group),
                    median_task_ms=median(r['elapsed_ms'] for r in group))

    def with_hits(group):
        return {(r['case'], r['language']) for r in group if r['requests']
                and all(q.get('cached') for q in r['requests'])}

    pairs = with_hits(groups['direct']) & with_hits(groups['compact'])
    summary = {'totals': {mode: metrics(rows) for mode, rows in groups.items() if rows}}
    if pairs:
        summary['paired_every_request_with_some_cache_hits'] = {
            mode: metrics([r for r in group if (r['case'], r['language']) in pairs])
            for mode, group in groups.items()}
    return summary


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--agent-root', type=Path)
    parser.add_argument('--summary', type=Path, help='Summarize a previous JSONL run without starting Desktop.')
    parser.add_argument('--mode', nargs='+', choices=['direct','compact'], default=['direct','compact'])
    parser.add_argument('--languages', nargs='+', choices=['zh','ja','en'], default=['zh','ja','en'])
    parser.add_argument('--case', nargs='+')
    parser.add_argument('--live', action='store_true')
    parser.add_argument('--output', type=Path)
    args = parser.parse_args()
    if args.summary:
        print(json.dumps(summarize(args.summary), indent=2))
        return
    if not args.agent_root:
        parser.error('Provide --agent-root pointing to the GXWorks Agent checkout')
    if args.live and not args.output:
        parser.error('--live requires a new --output file')
    args.agent_root = args.agent_root.resolve()
    load_agent(args.agent_root)
    from contextlib import nullcontext
    with HTTPServer(('127.0.0.1',0),Meter) as meter, (
            args.output.open('x',encoding='utf8') if args.output else nullcontext()) as output:
        thread = threading.Thread(target=meter.serve_forever, daemon=True)
        thread.start()
        try:
            run(meter, args, output)
        finally:
            meter.shutdown()
            thread.join()
    if args.output:
        print(json.dumps(summarize(args.output), indent=2))


if __name__ == '__main__':
    main()
