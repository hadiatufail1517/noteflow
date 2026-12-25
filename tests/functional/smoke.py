import os
from selenium import webdriver
from selenium.webdriver.chrome.options import Options

app_url = os.getenv('APP_URL', 'http://localhost:8080')
remote_url = os.getenv('SELENIUM_URL', 'http://localhost:4444/wd/hub')
options = Options()
options.add_argument('--headless=new')
options.add_argument('--no-sandbox')
options.add_argument('--disable-dev-shm-usage')
driver = webdriver.Remote(command_executor=remote_url, options=options)
try:
    driver.set_window_size(1440, 900)
    driver.get(app_url)
    assert driver.title, 'React page title is empty'
    assert driver.find_elements('tag name', 'body'), 'Application body did not render'
    assert 'noteflow' in driver.page_source.lower() or 'note' in driver.page_source.lower(), 'Noteflow UI content was not found'
    print(f'PASS: app loaded: title={driver.title!r}, url={driver.current_url}')
except Exception:
    os.makedirs('/artifacts', exist_ok=True)
    driver.save_screenshot('/artifacts/selenium-failure.png')
    raise
finally:
    driver.quit()
