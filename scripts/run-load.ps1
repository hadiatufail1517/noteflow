param(
  [string]$Target = 'http://127.0.0.1:30080',
  [int]$Users = 100,
  [int]$SpawnRate = 10,
  [int]$RunSeconds = 180
)
$ErrorActionPreference = 'Stop'
docker run --rm -p 8089:8089 -v "${PWD}\tests\load:/mnt/load:ro" locustio/locust:2.32.5 -f /mnt/load/locustfile.py --host $Target --users $Users --spawn-rate $SpawnRate --run-time "${RunSeconds}s" --headless --csv /mnt/load/results
