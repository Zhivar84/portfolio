"""Convert a supported VLESS URI to a private sing-box SOCKS endpoint."""
from urllib.parse import urlsplit, parse_qsl
from uuid import UUID


def config(link):
    url = urlsplit(link.strip())
    q = dict(parse_qsl(url.query))
    if url.scheme != 'vless' or not url.hostname or not url.port or url.password:
        raise ValueError()
    mode = q.get('type','tcp')
    security = q.get('security','none')
    if security not in ('tls','reality') or mode not in ('tcp','ws','grpc'):
        raise ValueError()
    if q.get('encryption','none')!='none' or q.get('allowInsecure')=='1':
        raise ValueError()
    tls = dict(enabled=True, server_name=q.get('sni') or url.hostname)
    if q.get('alpn'):
        tls['alpn'] = q['alpn'].split(',')
    if security=='reality' or q.get('fp'):
        tls['utls'] = dict(enabled=True, fingerprint=q.get('fp') or 'chrome')
    if security=='reality':
        tls['reality'] = dict(enabled=True, public_key=q['pbk'],short_id=q.get('sid',''))
    out = dict(type='vless',server=url.hostname,server_port=url.port,uuid=str(UUID(url.username or '')),tls=tls)
    if q.get('flow'):
        out['flow']=q['flow']
    if mode=='ws':
        out['transport']=dict(type='ws',path=q.get('path','/'),headers={'Host':q.get('host') or tls['server_name']})
    if mode=='grpc':
        out['transport']=dict(type='grpc',service_name=q.get('serviceName',''))
    return {'log':{'level':'error'},'inbounds':[dict(type='socks', listen='0.0.0.0',listen_port=1080)],'outbounds':[out]}
