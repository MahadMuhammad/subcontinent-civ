"""HDX COD-AB Nepal adm2 name -> English Wikipedia article title (mirror of Census 2021 district text)."""
WIKI_TITLE = {
    "Bhojpur": "Bhojpur District, Nepal", "Dang": "Dang District, Nepal", "Lalitpur": "Lalitpur District, Nepal",
    "Salyan": "Salyan District, Nepal", "Chitawan": "Chitwan District", "Dhanusa": "Dhanusha District",
    "Kapilbastu": "Kapilvastu District", "Terhathum": "Tehrathum District", "Tanahu": "Tanahun District",
    "Nawalparasi East": "Nawalpur District", "Nawalparasi West": "Nawalparasi (West of Bardaghat Susta) District",
    "Rukum East": "Eastern Rukum District", "Rukum West": "Western Rukum District",
}


def title(adm2_name):
    return WIKI_TITLE.get(adm2_name, f"{adm2_name} District")
