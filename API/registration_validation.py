import re

def validate_sa_id(id_number: str) -> bool:

    # Must contain exactly 13 ASCII digits
    
    return (
            isinstance(id_number, str)
            and len(id_number) == 13
            and id_number.isascii()
            and id_number.isdigit()
        ) 


def validate_sa_cellphone(number: str) -> bool:

    if not isinstance(number, str):
        return False

    return bool(re.fullmatch(r"0(?:6[0-9]|7[0-9]|8[0-9])[0-9]{7}",number))